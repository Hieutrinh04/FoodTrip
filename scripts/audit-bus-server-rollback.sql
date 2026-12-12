-- Run only against the intended linked server with `supabase db query --linked
-- --file scripts/audit-bus-server-rollback.sql`. No data survives ROLLBACK.
-- Exercises the deployed procedures with synthetic bank payloads, not a bank.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '90s';
create temporary table audit_bus_checks(name text, passed boolean) on commit drop;
create function pg_temp.verify(ok boolean, name text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Bus server audit failed: %', name; end if;
  insert into audit_bus_checks values(name,true);
end $$;
create function pg_temp.new_ticket(method text) returns jsonb language plpgsql as $$
declare source public.bus_trips; trip uuid; seat text;
begin
  select t.* into strict source from public.bus_trips t
    join public.bus_routes r on r.id=t.route_id join public.bus_operators o on o.id=r.operator_id
    join auth.users u on u.id=o.applicant_id
    where u.email='bus-demo-01@foodtrip.example.test' and not o.is_simulated
      and o.status='approved' and r.published and t.status='open'
    order by t.departs_at desc limit 1;
  insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
    values(source.route_id,source.vehicle_id,now()+interval '5 days'+random()*interval '1 day',source.price,source.layout,source.seat_count)
    returning id into trip;
  seat:=source.layout->'seats'->0->>'code';
  return public.bus_reserve(trip,array[seat],'Demo rollback audit','0900000000',method,gen_random_uuid(),source.price);
end $$;
do $audit$
declare customer uuid; owner_id uuid; admin_id uuid; k jsonb; q jsonb; result jsonb;
  v_id uuid; trip uuid; tx bigint:=9000000000000000+floor(random()*1000000)::bigint;
  amount bigint; half bigint; code text; seat text; rival jsonb; refund_token text;
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select id into strict owner_id from auth.users where email='bus-demo-01@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select user_id into strict admin_id from public.admin_users limit 1;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',customer,'aal','aal1')::text,true);
  k:=pg_temp.new_ticket('online'); v_id:=(k->>'id')::uuid; trip:=(k->'trip'->>'id')::uuid;
  amount:=(k->>'total_price')::bigint; half:=amount/2; code:=k->>'payment_code';
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',half,'content',code,'transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='underpaid' and public.bus_ticket(v_id)->>'status'='held','partial transfer keeps the ticket held');
  perform pg_temp.verify(public.bus_refund_quote(v_id)->>'reason'='payment-in-progress' and not (public.bus_refund_quote(v_id)->>'cancellable')::boolean,'partial transfer cannot be cancelled as a zero-refund unpaid ticket');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',half,'content',code,'transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  perform pg_temp.verify((result->>'duplicate')::boolean,'duplicate webhook is idempotent');
  tx:=tx+1;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',amount-half,'content',code,'transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  k:=public.bus_ticket(v_id);
  perform pg_temp.verify(result->>'outcome'='paid' and k->>'status'='confirmed' and k->>'payment_status'='paid','partial top-up confirms a paid ticket');
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.bus_my_tickets()) t where t->>'id'=v_id::text and t->>'payment_status'='paid'),'customer history reflects payment');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.bus_trip_manifest(trip)) t where t->>'id'=v_id::text and t->>'payment_status'='paid'),'operator manifest reflects payment');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  q:=public.bus_refund_quote(v_id);
  perform pg_temp.verify((q->>'refund')::bigint=amount,'free cancellation quotes the full paid amount');
  begin
    perform public.bus_cancel_ticket_checked(v_id,'QA rollback',null,null,null,'stale-token');
    raise exception 'Stale cancellation quote accepted';
  exception when invalid_parameter_value then
    if sqlerrm<>'quote-changed' then raise; end if;
    perform pg_temp.verify(true,'stale cancellation quote rejected without changing ticket');
  end;
  begin
    perform public.bus_cancel_ticket(v_id,'QA rollback',null,null,null);
    raise exception 'missing bank account was accepted';
  exception when invalid_parameter_value then
    if sqlerrm <> 'refund-account-required' then raise; end if;
  end;
  perform pg_temp.verify(public.bus_ticket(v_id)->>'status'='confirmed','invalid refund details leave the ticket unchanged');
  k:=public.bus_cancel_ticket_checked(v_id,'QA rollback only','QA BANK','0000000000','QA ROLLBACK',q->>'quote_token');
  perform pg_temp.verify(k->>'status'='cancelled' and k->>'payment_status'='refund_pending' and (k->>'refund_amount')::bigint=amount,'paid cancellation creates a full pending refund');
  set constraints bus_customer_lifecycle_notice immediate;
  set constraints bus_customer_lifecycle_notice deferred;
  perform pg_temp.verify((select count(*)=1 from public.notifications where user_id=customer and ref=v_id::text and kind='bus.ticket_cancelled'),'customer receives one cancellation notice after transaction state settles');
  perform pg_temp.verify(not exists(select 1 from public.bus_ticket_seats where ticket_id=v_id),'paid cancellation releases the seats');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform pg_temp.verify(not exists(select 1 from jsonb_array_elements(public.bus_trip_manifest(trip)) t where t->>'id'=v_id::text),'cancelled paid ticket leaves the operator manifest');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'aal','aal2')::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.admin_bus_refunds()) t where t->>'id'=v_id::text),'admin refund queue sees the cancellation');
  select x->>'refund_token' into refund_token from jsonb_array_elements(public.admin_bus_refunds()) x where x->>'id'=v_id::text;
  begin
    perform public.admin_complete_bus_refund_checked(v_id,'QA-ROLLBACK-NO-TRANSFER','stale-token');
    raise exception 'Stale refund token accepted';
  exception when invalid_parameter_value then perform pg_temp.verify(true,'stale refund snapshot rejected before acknowledgement'); end;
  perform public.admin_complete_bus_refund_checked(v_id,'QA-ROLLBACK-NO-TRANSFER',refund_token);
  perform public.admin_complete_bus_refund_checked(v_id,'QA-ROLLBACK-NO-TRANSFER',refund_token);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  k:=public.bus_ticket(v_id);
  perform pg_temp.verify(k->>'payment_status'='refunded' and k->>'refunded_at' is not null,'customer sees the completed refund');

  -- Hold expiry and payment arriving later, while the seat is still free.
  k:=pg_temp.new_ticket('online'); v_id:=(k->>'id')::uuid; code:=k->>'payment_code'; amount:=(k->>'total_price')::bigint;
  update public.bus_tickets set hold_until=now()-interval '1 minute' where id=v_id;
  perform public.bus_expire_holds();
  perform pg_temp.verify(public.bus_ticket(v_id)->>'status'='expired' and not exists(select 1 from public.bus_ticket_seats where ticket_id=v_id),'expired holds release inventory');
  tx:=tx+1;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',amount,'content',code,'transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='paid' and public.bus_ticket(v_id)->>'status'='confirmed' and exists(select 1 from public.bus_ticket_seats where ticket_id=v_id),'late transfer reclaims a free seat atomically');

  -- When another traveller has the expired seat, the late payment cannot steal it.
  k:=pg_temp.new_ticket('online'); v_id:=(k->>'id')::uuid; code:=k->>'payment_code'; amount:=(k->>'total_price')::bigint;
  trip:=(k->'trip'->>'id')::uuid; seat:=k->'seats'->>0;
  update public.bus_tickets set hold_until=now()-interval '1 minute' where id=v_id;
  perform public.bus_expire_holds();
  rival:=public.bus_reserve(trip,array[seat],'Demo second traveller','0900000000','direct',gen_random_uuid(),amount);
  tx:=tx+1;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',amount,'content',code,'transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='seats-gone' and (select ticket_id from public.bus_ticket_seats where trip_id=trip and seat_code=seat)=(rival->>'id')::uuid,'late transfer cannot steal a seat already rebooked');
  perform pg_temp.verify(exists(select 1 from public.payment_transactions where id=tx and bus_ticket_id=v_id and outcome='seats-gone'),'late transfer exception remains in the payment ledger');
  k:=pg_temp.new_ticket('direct'); tx:=tx+1;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',(k->>'total_price')::bigint,'content',k->>'payment_code','transferType','in','accountNumber','QA-ROLLBACK'), 'QA-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='pay-operator' and public.bus_ticket((k->>'id')::uuid)->>'payment_status'='unpaid','transfer for a direct ticket is flagged without changing operator collection');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'aal','aal2')::text,true);
  perform pg_temp.verify((public.admin_overview()->>'payments_attention')::bigint=(select count(*) from public.payment_transactions where provider='sepay' and outcome in ('underpaid','no-booking','not-pending','wrong-account','seats-gone','pay-operator')),'admin attention counter includes bus payment exceptions');

  -- All data in this file, including receipts, notifications and refund markers,
  -- is rolled back after the result set below. No external transfer is invoked.
end $audit$;
select name,passed from audit_bus_checks;
rollback;
