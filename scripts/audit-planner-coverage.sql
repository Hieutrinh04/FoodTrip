-- Search only. Roll back any lazily generated bus/flight fixtures.
begin;
set local statement_timeout='120s';
do $$
declare
 d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date+1;
 city_row record;
 departures jsonb;
 n int;
begin
 if (select count(distinct city) from public.properties where hotel_place_id like 'ft-demo-%-garden')<>22 then
  raise exception 'Expected 22 destinations';
 end if;
 foreach d in array array[d,d+89] loop
  departures:=public.tour_catalog_for_dates(d,d);
  for city_row in select city,lat-0.003 lat,lng+0.002 lng from public.properties where hotel_place_id like 'ft-demo-%-garden' loop
   select count(distinct t->>'tour_id') into n from jsonb_array_elements(departures) t
   where t->>'destination'=city_row.city and (t->>'available')::int>=8 and (t#>>'{payment,online}')::boolean
    and ((t->>'ends_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date=d;
   if n<3 then raise exception '% on %: only % tours',city_row.city,d,n; end if;
   select count(distinct h->>'id') into n from jsonb_array_elements(public.partner_hotels_near(city_row.lat,city_row.lng,30)) h
   cross join lateral public.hotel_room_quote(h->>'id',d,d+2,8) q
   where h->>'city'=city_row.city and (q#>>'{payment,online}')::boolean
   and exists(select from jsonb_array_elements(q->'rooms') r where (r->>'rooms_left')::int>0 and (r->>'total_price')::bigint>0);
   if n<3 then raise exception '% on %: only % stays',city_row.city,d,n; end if;
  end loop;
 end loop;
end $$;
select jsonb_array_length(public.bus_search('can-tho','hoi-an',current_date+3)) buses,
 jsonb_array_length(public.flight_demo_search('SGN','DAD',current_date+3)) flights;
rollback;
