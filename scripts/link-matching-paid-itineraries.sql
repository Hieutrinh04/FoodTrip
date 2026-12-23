-- Repair pre-autosave orders only when one private itinerary matches
-- the owner, dates, party, tours and every stop (excluding display metadata).
begin;
set local lock_timeout='5s';
with matches as (
 select o.id as order_id,p.id as trip_id,count(*) over(partition by o.id) as n
 from public.trip_orders o join public.itineraries p on p.user_id=o.user_id
   and p.start_date::text=o.source->0->'itinerary'->>'startDate'
   and p.city_id=o.source->0->'itinerary'->'city'->>'id'
   and p.people::text=o.source->0->'itinerary'->>'people'
   and p.transport=o.source->0->'itinerary'->>'transport'
   and p.tours=o.source->0->'itinerary'->'tours'
   and (select jsonb_agg(coalesce((select jsonb_agg(x - '_tripStartDate' - '_tripOrigin' - '_tripServices' - 'placeSnapshot' order by n) from jsonb_array_elements(d) with ordinality v(x,n)),'[]'::jsonb) order by k) from jsonb_array_elements(p.days) with ordinality a(d,k))=(select jsonb_agg(coalesce((select jsonb_agg(x - '_tripStartDate' - '_tripOrigin' - '_tripServices' - 'placeSnapshot' order by n) from jsonb_array_elements(d) with ordinality v(x,n)),'[]'::jsonb) order by k) from jsonb_array_elements(o.source->0->'itinerary'->'days') with ordinality a(d,k))
 where o.state='paid' and o.saved_itinerary_id is null and not p.is_public
 and jsonb_array_length(p.days)>0
)
update public.trip_orders o set saved_itinerary_id=m.trip_id
 from matches m where o.id=m.order_id and m.n=1 and o.saved_itinerary_id is null and o.state='paid';
commit;
