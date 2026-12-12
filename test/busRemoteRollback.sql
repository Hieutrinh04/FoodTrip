-- Linked-server smoke test. All fixtures, tickets, payment rows and notifications
-- live in ONE transaction and are rolled back. No bank/provider requests.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
do $$
declare
  owner_id uuid := gen_random_uuid(); customer_id uuid := gen_random_uuid();
  stranger_id uuid := gen_random_uuid(); admin_id uuid := gen_random_uuid();
  op uuid; vehicle uuid; route uuid; trip uuid; held jsonb; direct jsonb; result jsonb;
  key uuid := gen_random_uuid(); day date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 3;
  tx bigint := 8000000000000000 + floor(random() * 1000000000000)::bigint;
begin
  insert into auth.users(id,aud,role,email) values
    (owner_id,'authenticated','authenticated',owner_id||'@example.test'),
    (customer_id,'authenticated','authenticated',customer_id||'@example.test'),
    (stranger_id,'authenticated','authenticated',stranger_id||'@example.test'),
    (admin_id,'authenticated','authenticated',admin_id||'@example.test');
  insert into public.admin_users(user_id) values(admin_id);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  execute 'set local role authenticated';
  op := public.bus_apply('QA rollback bus','0900000000','QA rollback only',null,'');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform public.admin_set_bus_operator(op,'approved','QA rollback',8);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  vehicle := public.bus_save_vehicle(op,null,'QA rollback coach','limousine',
    '{"decks":1,"rows":1,"cols":3,"seats":[{"code":"A1","deck":0,"row":0,"col":0},{"code":"A2","deck":0,"row":0,"col":1},{"code":"A3","deck":0,"row":0,"col":2}]}'::jsonb);
  route := public.bus_save_route(op,null,
    '{"from_stop":"hanoi","to_stop":"sapa","from_name":"QA Hanoi","to_name":"QA Sapa","pickup":"QA pickup","dropoff":"QA dropoff","duration_minutes":330,"free_cancel_hours":24,"published":true}'::jsonb);
  if public.bus_schedule_trips(route,vehicle,day,day,array['07:00'],300000) <> 1 then raise exception 'schedule-failed'; end if;
  result := public.bus_search('hanoi','sapa',day);
  select (e->>'id')::uuid into trip from jsonb_array_elements(result) e where e->'route'->>'id' = route::text;
  if trip is null then raise exception 'search-failed'; end if;
  perform set_config('request.jwt.claim.sub',customer_id::text,true);
  held := public.bus_reserve(trip,array['A2','A1'],'QA traveller','0900000000','online',key,600000);
  if held->>'status' <> 'held' then raise exception 'hold-failed'; end if;
  if public.bus_reserve(trip,array['A1','A2'],'QA traveller','0900000000','online',key,600000)->>'id' <> held->>'id' then raise exception 'retry-failed'; end if;
  perform set_config('request.jwt.claim.sub',stranger_id::text,true);
  begin
    perform public.bus_ticket((held->>'id')::uuid);
    raise exception 'ticket-ownership-failed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.bus_reserve(trip,array['A1'],'QA other','0900000001','direct',gen_random_uuid(),300000);
    raise exception 'seat-conflict-failed';
  exception when unique_violation then null; end;
  direct := public.bus_reserve(trip,array['A3'],'QA other','0900000001','direct',gen_random_uuid(),300000);
  if direct->>'status' <> 'confirmed' then raise exception 'direct-failed'; end if;
  execute 'reset role';
  -- Expiration and a late transfer while the original seats are still free.
  update public.bus_tickets set hold_until = now() - interval '1 minute' where id = (held->>'id')::uuid;
  perform public.bus_expire_holds();
  if (public.bus_trip_detail(trip)->'taken') <> '["A3"]'::jsonb then raise exception 'expiration-failed'; end if;
  execute 'set local role service_role';
  result := public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferType','in','transferAmount',200000,'content',held->>'payment_code','accountNumber','QA-ROLLBACK'),'QA-ROLLBACK',false);
  if result->>'outcome' <> 'underpaid' then raise exception 'partial-payment-failed'; end if;
  result := public.apply_sepay_transfer(jsonb_build_object('id',tx+1,'transferType','in','transferAmount',400000,'content',held->>'payment_code','accountNumber','QA-ROLLBACK'),'QA-ROLLBACK',false);
  if result->>'outcome' <> 'paid' or result->>'kind' <> 'bus' then raise exception 'payment-failed'; end if;
  result := public.apply_sepay_transfer(jsonb_build_object('id',tx+1,'transferType','in','transferAmount',400000,'content',held->>'payment_code','accountNumber','QA-ROLLBACK'),'QA-ROLLBACK',false);
  if (result->>'duplicate')::boolean is not true then raise exception 'duplicate-payment-failed'; end if;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub',customer_id::text,true);
  result := public.bus_ticket((held->>'id')::uuid);
  if result->>'status' <> 'confirmed' or result->>'payment_status' <> 'paid' then raise exception 'ticket-confirmation-failed'; end if;
  result := public.bus_cancel_ticket((held->>'id')::uuid,'QA rollback','TEST','0123456789','QA TRAVELLER');
  if result->>'payment_status' <> 'refund_pending' or (result->>'refund_amount')::bigint <> 600000 then raise exception 'refund-failed'; end if;
  perform set_config('request.jwt.claim.sub',stranger_id::text,true);
  result := public.bus_cancel_ticket((direct->>'id')::uuid,'QA rollback','','','');
  if result->>'status' <> 'cancelled' then raise exception 'direct-cancel-failed'; end if;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform public.admin_complete_bus_refund((held->>'id')::uuid,'QA-ROLLBACK');
  execute 'reset role';
  if not exists(select 1 from public.bus_tickets where id=(held->>'id')::uuid and payment_status='refunded') then raise exception 'refund-completion-failed'; end if;
end $$;
rollback;
select 'PASS: bus search, hold, retry, ownership, seat conflict, direct ticket, expiry, partial/late payment, duplicate payment, cancellation and refund; all fixtures rolled back' as result;
