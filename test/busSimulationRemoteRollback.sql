-- Exercises the seeded simulation on the linked server without keeping test
-- accounts, tickets or notifications. No external bank/provider calls.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare
  customer_id uuid:=gen_random_uuid(); stranger_id uuid:=gen_random_uuid();
  trip_id uuid; ticket jsonb; result jsonb; selected text[];
  key uuid:=gen_random_uuid(); tx bigint:=8000000000000000+floor(random()*1000000000000)::bigint;
begin
  select t.id into trip_id from public.bus_trips t
    join public.bus_routes r on r.id=t.route_id join public.bus_operators o on o.id=r.operator_id
    where o.is_simulated and o.status='approved' and r.published and t.status='open'
      and t.departs_at>now()+interval '2 days' order by t.departs_at limit 1;
  if trip_id is null then raise exception 'simulation-inventory-missing'; end if;
  select array_agg(code order by code) into selected from (
    select seat->>'code' as code from public.bus_trips t,jsonb_array_elements(t.layout->'seats') seat
      where t.id=trip_id and not exists(select 1 from public.bus_ticket_seats s where s.trip_id=t.id and s.seat_code=seat->>'code')
      order by code limit 2) available;
  if cardinality(selected)<>2 then raise exception 'need-two-free-seats'; end if;
  insert into auth.users(id,aud,role,email) values
    (customer_id,'authenticated','authenticated',customer_id||'@example.test'),
    (stranger_id,'authenticated','authenticated',stranger_id||'@example.test');
  perform set_config('request.jwt.claim.sub',customer_id::text,true);
  execute 'set local role authenticated';
  result:=public.bus_trip_detail(trip_id);
  ticket:=public.bus_reserve(trip_id,selected,'QA simulation traveller','0900000000','online',key,(result->>'price')::bigint*2);
  if not(ticket->>'is_simulated')::boolean or ticket->>'status'<>'held' then raise exception 'simulated-hold-failed'; end if;
  if public.bus_reserve(trip_id,selected,'QA simulation traveller','0900000000','online',key,(result->>'price')::bigint*2)->>'id'<>ticket->>'id' then raise exception 'retry-failed'; end if;
  perform set_config('request.jwt.claim.sub',stranger_id::text,true);
  begin
    perform public.bus_confirm_simulated_payment((ticket->>'id')::uuid);
    raise exception 'ownership-check-failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.bus_reserve(trip_id,selected,'QA other traveller','0900000000','online',gen_random_uuid(),(result->>'price')::bigint*2);
    raise exception 'seat-conflict-check-failed';
  exception when unique_violation then null; end;
  perform set_config('request.jwt.claim.sub',customer_id::text,true);
  result:=public.bus_confirm_simulated_payment((ticket->>'id')::uuid);
  if result->>'status'<>'confirmed' or result->>'payment_status'<>'paid' then raise exception 'simulation-confirmation-failed'; end if;
  if not exists(select 1 from jsonb_array_elements(public.bus_my_tickets()) t where t->>'id'=ticket->>'id') then raise exception 'ticket-persistence-failed'; end if;
  result:=public.bus_confirm_simulated_payment((ticket->>'id')::uuid);
  if result->>'id'<>ticket->>'id' then raise exception 'confirmation-retry-failed'; end if;
  execute 'set local role service_role';
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',ticket->'total_price','transferType','in','content',ticket->>'payment_code','accountNumber','QA'),'QA',false);
  if result->>'outcome'<>'simulation-ticket' then raise exception 'bank-payment-isolation-failed'; end if;
  execute 'set local role authenticated';
  result:=public.bus_cancel_ticket((ticket->>'id')::uuid,'QA rollback',null,null,null);
  if result->>'status'<>'cancelled' or result->>'payment_status'<>'refunded' then raise exception 'automatic-simulation-refund-failed'; end if;
  execute 'reset role';
  if exists(select 1 from public.bus_ticket_seats where ticket_id=(ticket->>'id')::uuid) then raise exception 'seat-release-failed'; end if;
  if exists(select 1 from public.payment_transactions where bus_ticket_id=(ticket->>'id')::uuid) then raise exception 'real-financial-record-failed'; end if;
end $$;
rollback;
select 'PASS: simulated hold, persistence, retry, ownership, seat conflict, payment confirmation, bank isolation, cancellation, automatic refund and seat release; test data rolled back' as result;
