-- Entire Demo network on the linked server; all data rolls back. No bank APIs.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
create temporary table flight_coverage_checks(name text,passed boolean) on commit drop;
create function pg_temp.check_flight(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Flight coverage audit failed: %',name; end if;
insert into flight_coverage_checks values(name,true); end $$;
do $audit$
declare a record; b record; found jsonb; again jsonb; outbound jsonb; inbound jsonb; ticket jsonb; customer uuid;
  day date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date+360; covered int:=0; ledger bigint;
begin
  select count(*) into ledger from public.payment_transactions;
  perform pg_temp.check_flight((select count(*)=22 from private.flight_demo_airports),'all 22 listed airports are present');
  for a in select iata from private.flight_demo_airports loop
    for b in select iata from private.flight_demo_airports where iata<>a.iata loop
      found:=public.flight_demo_search(a.iata,b.iata,day);
      perform pg_temp.check_flight(jsonb_array_length(found)>=7,'seven departures: '||a.iata||' → '||b.iata);
      covered:=covered+1;
    end loop;
  end loop;
  perform pg_temp.check_flight(covered=462,'all 462 airport pairs covered');
  found:=public.flight_demo_search('SGN','HPH',day);
  again:=public.flight_demo_search(' sgn ','hph',day);
  perform pg_temp.check_flight(found=again,'repeat search preserves flights and normalizes IATA');
  perform pg_temp.check_flight(jsonb_array_length(public.flight_demo_search('CAH','DIN',(now() at time zone 'Asia/Ho_Chi_Minh')::date+365))>=7,'far-future flights exist through day 365');
  outbound:=found->0;
  inbound:=public.flight_demo_search('HPH','SGN',day+2)->0;
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  perform set_config('request.jwt.claim.sub',customer::text,true);
  ticket:=public.flight_demo_reserve((outbound->>'id')::uuid,(inbound->>'id')::uuid,array['Demo coverage An','Demo coverage Binh'],'0900000000',gen_random_uuid(),((outbound->>'price')::bigint+(inbound->>'price')::bigint)*2);
  perform pg_temp.check_flight(ticket->>'status'='held' and jsonb_array_length(ticket->'legs')=2,'round-trip order persists both legs');
  perform pg_temp.check_flight((public.flight_demo_search('SGN','HPH',day)->0->>'seats_left')::int=(outbound->>'seats_left')::int-2,'search reflects held seats without replenishing them');
  ticket:=public.flight_demo_confirm((ticket->>'id')::uuid);
  perform pg_temp.check_flight(ticket->>'payment_status'='paid','Demo payment confirms the stored order');
  ticket:=public.flight_demo_cancel((ticket->>'id')::uuid);
  perform pg_temp.check_flight(ticket->>'payment_status'='refunded' and (ticket->>'refund_amount')::bigint=(ticket->>'total_price')::bigint,'Demo cancellation records full refund');
  perform pg_temp.check_flight((public.flight_demo_search('SGN','HPH',day)->0->>'seats_left')::int=(outbound->>'seats_left')::int,'cancellation releases outbound seats');
  perform pg_temp.check_flight((public.flight_demo_search('HPH','SGN',day+2)->0->>'seats_left')::int=(inbound->>'seats_left')::int,'cancellation releases return seats');
  ticket:=public.flight_demo_reserve((outbound->>'id')::uuid,null,array['Demo one-way coverage'],'0900000000',gen_random_uuid(),(outbound->>'price')::bigint);
  perform pg_temp.check_flight(ticket->>'status'='held' and jsonb_array_length(ticket->'legs')=1,'one-way order persists without a return flight');
  ticket:=public.flight_demo_cancel((ticket->>'id')::uuid);
  perform pg_temp.check_flight(ticket->>'status'='cancelled' and ticket->>'payment_status'='unpaid','unpaid one-way cancellation does not create a refund');
  perform pg_temp.check_flight((select count(*)=ledger from public.payment_transactions),'Demo flight flow never creates bank ledger entries');
end $audit$;
select * from flight_coverage_checks;
rollback;
