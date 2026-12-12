-- Linked server: all test flights, seats, orders and Demo refunds ROLLBACK.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create temporary table seat_checks(name text,passed boolean) on commit drop;
create function pg_temp.check_seat(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Flight seat audit failed: %',name; end if;
insert into seat_checks values(name,true); end $$;
do $audit$
declare outbound uuid; inbound uuid; customer uuid; stranger uuid; request uuid:=gen_random_uuid(); failed_key uuid:=gen_random_uuid();
  held jsonb; result jsonb; rejected boolean; at timestamptz:=now()+interval '310 days'+random()*interval '1 hour';
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  select id into strict stranger from auth.users where email='bus-demo-03@foodtrip.example.test';
  insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('SGN','HPH',at,at+interval '2 hours',950000) returning id into outbound;
  insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('HPH','SGN',at+interval '2 days',at+interval '2 days 2 hours',950000) returning id into inbound;
  perform pg_temp.check_seat(public.flight_demo_seatmap(outbound)->'taken'='[]'::jsonb,'new seat map starts empty');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  held:=public.flight_demo_reserve_seats(outbound,inbound,array['Demo seat An','Demo seat Binh'],'0900000000',request,3800000,array[6,1],array[13,14]);
  perform pg_temp.check_seat(held->'legs'->0->'seats'='["1F","1A"]'::jsonb and held->'legs'->1->'seats'='["3A","3B"]'::jsonb,'each leg preserves passenger seat order');
  perform pg_temp.check_seat(public.flight_demo_seatmap(outbound)->'taken'='[1,6]'::jsonb,'public map shows occupied seat numbers only');
  perform pg_temp.check_seat(public.flight_demo_reserve_seats(outbound,inbound,array['Demo seat An','Demo seat Binh'],'0900000000',request,3800000,array[6,1],array[13,14])->>'id'=held->>'id','retry returns original booking');
  perform pg_temp.check_seat(public.flight_demo_for_request(request)->>'id'=held->>'id','lost response recovers own booking');
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  perform pg_temp.check_seat(public.flight_demo_for_request(request) is null,'another account cannot recover booking');
  rejected:=false;
  begin perform public.flight_demo_reserve_seats(outbound,inbound,array['Demo other An','Demo other Binh'],'0900000000',failed_key,3800000,array[7,8],array[13,15]);
  exception when unique_violation then rejected:=sqlerrm='seat-taken'; end;
  perform pg_temp.check_seat(rejected,'return seat collision rejects whole order');
  perform pg_temp.check_seat(not exists(select 1 from public.flight_demo_bookings where request_key=failed_key) and not exists(select 1 from public.flight_demo_seats where flight_id=outbound and seat=any(array[7,8])),'collision leaves no partial outbound hold');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  result:=public.flight_demo_confirm((held->>'id')::uuid);
  perform pg_temp.check_seat(result->>'payment_status'='paid','selected-seat booking confirms Demo payment');
  result:=public.flight_demo_cancel((held->>'id')::uuid);
  perform pg_temp.check_seat(result->>'payment_status'='refunded' and (result->>'refund_amount')::bigint=3800000,'selected-seat booking refunds full Demo total');
  perform pg_temp.check_seat(public.flight_demo_seatmap(outbound)->'taken'='[]'::jsonb and public.flight_demo_seatmap(inbound)->'taken'='[]'::jsonb,'cancellation releases both selected seat sets');
  perform pg_temp.check_seat(public.flight_demo_reserve_seats(outbound,inbound,array['Demo seat An','Demo seat Binh'],'0900000000',request,3800000,array[6,1],array[13,14])->>'status'='cancelled','retry cannot revive cancelled seats');
  result:=public.flight_demo_reserve_seats(outbound,null,array['Demo expiry seat'],'0900000000',gen_random_uuid(),950000,array[72],null);
  perform pg_temp.check_seat(result->'legs'->0->'seats'='["12F"]'::jsonb,'one-way supports last-row window seat');
  update public.flight_demo_bookings set hold_until=now()-interval '1 minute' where id=(result->>'id')::uuid;
  perform pg_temp.check_seat(public.flight_demo_seatmap(outbound)->'taken'='[]'::jsonb,'expired holds disappear from the seat map');
end $audit$;
select * from seat_checks;
rollback;
