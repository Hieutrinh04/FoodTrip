-- Explicit linked-server audit. Synthetic receipts and fixture trips all ROLLBACK.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create temporary table audit_roundtrip_checks(name text, passed boolean) on commit drop;
create function pg_temp.verify(ok boolean,name text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Roundtrip audit failed: %',name; end if;
  insert into audit_roundtrip_checks values(name,true);
end $$;
create function pg_temp.group_fixture() returns jsonb language plpgsql as $$
declare a public.bus_trips; b public.bus_trips; a_id uuid; b_id uuid;
begin
  select t.* into strict a from public.bus_trips t join public.bus_routes r on r.id=t.route_id
    join public.bus_operators o on o.id=r.operator_id join auth.users u on u.id=o.applicant_id
    where u.email='bus-demo-01@foodtrip.example.test' and not o.is_simulated and o.status='approved'
      and r.published and r.from_stop='hanoi' and r.to_stop='sapa' order by t.departs_at desc limit 1;
  select t.* into strict b from public.bus_trips t join public.bus_routes r on r.id=t.route_id
    join public.bus_operators o on o.id=r.operator_id join auth.users u on u.id=o.applicant_id
    where u.email='bus-demo-01@foodtrip.example.test' and not o.is_simulated and o.status='approved'
      and r.published and r.from_stop='sapa' and r.to_stop='hanoi' order by t.departs_at desc limit 1;
  insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
    values(a.route_id,a.vehicle_id,now()+interval '5 days'+random()*interval '1 hour',a.price,a.layout,a.seat_count) returning id into a_id;
  insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
    values(b.route_id,b.vehicle_id,now()+interval '7 days'+random()*interval '1 hour',b.price,b.layout,b.seat_count) returning id into b_id;
  return public.bus_reserve_roundtrip(a_id,b_id,array[a.layout->'seats'->0->>'code'],array[b.layout->'seats'->0->>'code'],
    'Demo roundtrip rollback','0900000000',gen_random_uuid(),a.price,b.price);
end $$;
do $audit$
declare customer uuid; owner_id uuid; admin_id uuid; g jsonb; paid jsonb; result jsonb; k jsonb;
  tx bigint:=9100000000000000+floor(random()*1000000)::bigint; amount bigint; group_id uuid; late jsonb; rival jsonb; initial_quote text; stale_refund text; changed boolean;
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select id into strict owner_id from auth.users where email='bus-demo-01@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select user_id into strict admin_id from public.admin_users limit 1;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',customer,'aal','aal1')::text,true);
  g:=pg_temp.group_fixture(); group_id:=(g->>'id')::uuid; amount:=(g->>'total_price')::bigint;
  initial_quote:=public.bus_roundtrip_refund_quote(group_id)->>'quote_token';
  perform pg_temp.verify((public.bus_roundtrip_for_request((select request_key from public.bus_roundtrip_orders where id=group_id))->>'id')::uuid=group_id,'recover committed order by request key');
  perform pg_temp.verify(g->>'status'='held' and jsonb_array_length(g->'tickets')=2,'two held legs in one order');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',amount/2,'content',g->>'payment_code','transferType','in','accountNumber','QA-ROUNDTRIP-ROLLBACK'),'QA-ROUNDTRIP-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='underpaid','underpayment confirms neither leg');
  perform pg_temp.verify(public.bus_roundtrip_refund_quote(group_id)->>'reason'='payment-in-progress' and not (public.bus_roundtrip_refund_quote(group_id)->>'cancellable')::boolean,'partial round-trip transfer requires reconciliation before cancellation');
  perform pg_temp.verify(not exists(select 1 from public.bus_tickets where roundtrip_id=group_id and payment_status='paid'),'no partial paid ticket');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',amount/2,'content',g->>'payment_code','transferType','in','accountNumber','QA-ROUNDTRIP-ROLLBACK'),'QA-ROUNDTRIP-ROLLBACK',false);
  perform pg_temp.verify((result->>'duplicate')::boolean,'duplicate receipt is idempotent');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx+1,'transferAmount',amount-amount/2,'content',g->>'payment_code','transferType','in','accountNumber','QA-ROUNDTRIP-ROLLBACK'),'QA-ROUNDTRIP-ROLLBACK',false);
  paid:=public.bus_roundtrip_ticket(group_id);
  perform pg_temp.verify(result->>'outcome'='paid' and not exists(select 1 from jsonb_array_elements(paid->'tickets') x where x->>'payment_status'<>'paid'),'one receipt confirms both legs');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  for k in select * from jsonb_array_elements(paid->'tickets') loop
    perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.bus_trip_manifest((k->'trip'->>'id')::uuid)) x where x->>'id'=k->>'id' and x->>'payment_status'='paid' and x->>'payment_code'=paid->>'payment_code'),'operator sees paid leg with common code');
  end loop;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify((public.bus_roundtrip_refund_quote(group_id)->>'refund')::bigint=amount,'combined refund quote');
  changed:=false;
  begin
    perform public.bus_cancel_roundtrip_checked(group_id,'QA stale quote',null,null,null,initial_quote);
  exception when sqlstate '22023' then changed:=sqlerrm='quote-changed'; end;
  perform pg_temp.verify(changed,'stale unpaid quote cannot cancel a now-paid order');
  g:=public.bus_cancel_roundtrip_checked(group_id,'QA rollback','QA BANK','0123456789','DEMO QA',public.bus_roundtrip_refund_quote(group_id)->>'quote_token');
  perform pg_temp.verify(g->>'status'='cancelled' and g->>'payment_status'='refund_pending','both cancelled and one refund pending');
  set constraints bus_customer_lifecycle_notice immediate;
  set constraints bus_customer_lifecycle_notice deferred;
  perform pg_temp.verify((select count(*)=1 from public.notifications where ref=group_id::text and kind='bus.order_cancelled'),'one combined cancellation notice for both final legs');
  perform pg_temp.verify(not exists(select 1 from public.notifications where ref=group_id::text and kind='bus.order_changed'),'no transient half-cancelled notice');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=group_id::text and (x->>'refund_amount')::bigint=amount),'admin one refund amount');
  select x->>'refund_token' into stale_refund from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=group_id::text;
  update public.bus_tickets set refund_holder='DEMO QA UPDATED' where roundtrip_id=group_id;
  changed:=false;
  begin
    perform public.admin_complete_bus_roundtrip_refund_checked(group_id,'QA STALE REFUND',stale_refund);
  exception when sqlstate '22023' then changed:=sqlerrm='refund-changed'; end;
  perform pg_temp.verify(changed,'changed receiving account invalidates admin refund confirmation');
  perform public.admin_complete_bus_roundtrip_refund_checked(group_id,'QA-ROUNDTRIP-ROLLBACK',(select x->>'refund_token' from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=group_id::text));
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(public.bus_roundtrip_ticket(group_id)->>'payment_status'='refunded','one refund reference settles both legs');
  perform pg_temp.verify(not exists(select 1 from public.bus_ticket_seats s join public.bus_tickets t on t.id=s.ticket_id where t.roundtrip_id=group_id),'all grouped seats released');
  late:=pg_temp.group_fixture(); group_id:=(late->>'id')::uuid;
  update public.bus_tickets set hold_until=now()-interval '1 minute' where roundtrip_id=group_id;
  perform public.bus_expire_holds();
  k:=late->'tickets'->1;
  rival:=public.bus_reserve((k->'trip'->>'id')::uuid,array[k->'seats'->>0],'Demo rival','0900000000','direct',gen_random_uuid(),(k->>'total_price')::bigint);
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx+2,'transferAmount',late->>'total_price','content',late->>'payment_code','transferType','in','accountNumber','QA-ROUNDTRIP-ROLLBACK'),'QA-ROUNDTRIP-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='seats-gone','late payment cannot take another passenger seat');
  perform pg_temp.verify(not exists(select 1 from public.bus_ticket_seats s join public.bus_tickets t on t.id=s.ticket_id where t.roundtrip_id=group_id),'late conflict takes neither leg');
  -- Owner cancels one paid leg, then the customer cancels the other while admin has the first refund open.
  g:=pg_temp.group_fixture(); group_id:=(g->>'id')::uuid;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx+3,'transferAmount',g->>'total_price','content',g->>'payment_code','transferType','in','accountNumber','QA-ROUNDTRIP-ROLLBACK'),'QA-ROUNDTRIP-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='paid','second fixture paid together');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.bus_set_trip((g->'tickets'->0->'trip'->>'id')::uuid,'cancelled',null);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform public.bus_roundtrip_refund_account(group_id,'QA BANK','0123456789','DEMO QA');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  select x->>'refund_token' into stale_refund from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=group_id::text;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  g:=public.bus_cancel_roundtrip_checked(group_id,'QA cancel remaining','QA NEW BANK','1234567890','DEMO QA NEW',public.bus_roundtrip_refund_quote(group_id)->>'quote_token');
  perform pg_temp.verify((select count(distinct(refund_bank,refund_account,refund_holder))=1 from public.bus_tickets where roundtrip_id=group_id and payment_status='refund_pending'),'staged cancellations share one receiving account');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  changed:=false;
  begin
    perform public.admin_complete_bus_roundtrip_refund_checked(group_id,'QA STALE ONE LEG',stale_refund);
  exception when sqlstate '22023' then changed:=sqlerrm='refund-changed'; end;
  perform pg_temp.verify(changed,'adding second refund invalidates first-leg admin amount');
  select x->>'refund_token' into stale_refund from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=group_id::text;
  perform public.admin_complete_bus_roundtrip_refund_checked(group_id,'QA BOTH LEGS REFUNDED',stale_refund);
  perform public.admin_complete_bus_roundtrip_refund_checked(group_id,'QA DUPLICATE REFUND',stale_refund);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(public.bus_roundtrip_ticket(group_id)->>'payment_status'='refunded','split cancellations end with one combined refund');
  perform pg_temp.verify(not exists(select 1 from public.bus_tickets where roundtrip_id=group_id and refund_reference<>'QA BOTH LEGS REFUNDED'),'refund retry preserves original reference');

end $audit$;
select * from audit_roundtrip_checks;
rollback;
