-- Check public searches without reserving seats or persisting test routes.
begin;
set local statement_timeout='120s';
do $$
declare
 d date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date+14;
 a text;
 b text;
begin
 for a in select slug from private.bus_demo_stops where slug<>'ho-chi-minh-city' loop
  if jsonb_array_length(public.bus_search('ho-chi-minh-city',a,d))<7
   or jsonb_array_length(public.bus_search(a,'ho-chi-minh-city',d+2))<7 then
    raise exception 'Missing bus slots: %',a;
  end if;
 end loop;
 for a,b in select x.iata,y.iata from private.flight_demo_airports x cross join private.flight_demo_airports y where x.iata<>y.iata loop
  if jsonb_array_length(public.flight_demo_search(a,b,d))<7 then
    raise exception 'Missing flight slots: % -> %',a,b;
  end if;
 end loop;
end $$;
select (select count(*) from private.bus_demo_stops) bus_stops,
 (select count(*) from private.flight_demo_airports) airports;
rollback;
