-- Synthetic bank receipts only: every fixture and acknowledgement ROLLBACK.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create temporary table small_transfer_checks(name text,passed boolean) on commit drop;
create function pg_temp.verify(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Small transfer audit failed: %',name; end if; insert into small_transfer_checks values(name,true); end $$;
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
  a.price:=960000; b.price:=960000;
  insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
    values(a.route_id,a.vehicle_id,now()+interval '5 days'+random()*interval '1 hour',a.price,a.layout,a.seat_count) returning id into a_id;
  insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
    values(b.route_id,b.vehicle_id,now()+interval '7 days'+random()*interval '1 hour',b.price,b.layout,b.seat_count) returning id into b_id;
  return public.bus_reserve_roundtrip(a_id,b_id,array[a.layout->'seats'->0->>'code'],array[b.layout->'seats'->0->>'code'],
    'Demo roundtrip rollback','0900000000',gen_random_uuid(),a.price,b.price);
end $$;
do $audit$
declare customer uuid; owner_id uuid; admin_id uuid; g jsonb; q jsonb; p jsonb; token text;
  tx bigint:=9300000000000000+floor(random()*1000000)::bigint;
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  select id into strict owner_id from auth.users where email='bus-demo-01@foodtrip.example.test';
  select user_id into strict admin_id from public.admin_users limit 1;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  g:=pg_temp.group_fixture();
  perform pg_temp.verify((g->>'total_price')::bigint=1920000 and (g->>'transfer_total')::bigint=1920,'illustrative 1920000 requires only 1920 real transfer');
  perform pg_temp.verify(not exists(select 1 from jsonb_array_elements(g->'tickets') k where (k->>'transfer_total')::bigint<>960),'actual amount allocated to both legs');
  p:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',1000,'transferType','in','accountNumber','QA-SMALL','content',g->>'payment_code'),'QA-SMALL',false);
  perform pg_temp.verify(p->>'outcome'='underpaid','1000 partial transfer is not enough');
  perform pg_temp.verify(public.bus_roundtrip_refund_quote((g->>'id')::uuid)->>'reason'='payment-in-progress','partial transfer cannot be cancelled with zero refund');
  tx:=tx+1;
  p:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',920,'transferType','in','accountNumber','QA-SMALL','content',g->>'payment_code'),'QA-SMALL',false);
  perform pg_temp.verify(p->>'outcome'='paid','920 top-up confirms both legs');
  p:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',920,'transferType','in','accountNumber','QA-SMALL','content',g->>'payment_code'),'QA-SMALL',false);
  perform pg_temp.verify((p->>'duplicate')::boolean,'repeated bank receipt is idempotent');
  q:=public.bus_roundtrip_refund_quote((g->>'id')::uuid);
  perform pg_temp.verify((q->>'refund')::bigint=1920,'refund quote uses real transfer total');
  g:=public.bus_cancel_roundtrip_checked((g->>'id')::uuid,'QA only','QA BANK','0123456789','DEMO QA',q->>'quote_token');
  perform pg_temp.verify((g->>'refund_amount')::bigint=1920 and g->>'payment_status'='refund_pending','cancellation queues only 1920 for refund');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'aal','aal2')::text,true);
  select x->>'refund_token' into strict token from jsonb_array_elements(public.admin_bus_roundtrip_refunds()) x where x->>'id'=g->>'id';
  perform public.admin_complete_bus_roundtrip_refund_checked((g->>'id')::uuid,'QA-SMALL-NO-BANK-TRANSFER',token);
  perform public.admin_complete_bus_roundtrip_refund_checked((g->>'id')::uuid,'QA-SMALL-NO-BANK-TRANSFER',token);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(public.bus_roundtrip_ticket((g->>'id')::uuid)->>'payment_status'='refunded','customer sees the completed small refund');
  perform pg_temp.verify((select sum(amount)=1920 from public.payment_transactions where bus_roundtrip_id=(g->>'id')::uuid),'ledger records actual bank amount without multiplying by 1000');
end $audit$;
select * from small_transfer_checks;
rollback;
