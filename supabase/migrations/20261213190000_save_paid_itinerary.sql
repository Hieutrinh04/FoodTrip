begin;
set local lock_timeout='5s';
alter table public.trip_orders add column if not exists saved_itinerary_id uuid
 references public.itineraries(id) on delete set null;
create index if not exists trip_orders_saved_itinerary on public.trip_orders(saved_itinerary_id)
 where saved_itinerary_id is not null;

-- Only use the owner's checkout snapshot. No contact, passenger or bank fields.
create or replace function private.save_paid_itinerary(o public.trip_orders) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 p jsonb:=o.source->0->'itinerary'; days_data jsonb:=p->'days';
 city text:=nullif(p#>>'{city,id}','custom'); custom_name text;
 trip uuid; first_day int; meta jsonb; services jsonb; stays jsonb; tours_data jsonb;
begin
 if o.state is distinct from 'paid' or o.paid_at is null then return null; end if;
 if o.saved_itinerary_id is not null then return o.saved_itinerary_id; end if;
 if jsonb_typeof(days_data) is distinct from 'array' or jsonb_array_length(days_data)=0 then return null; end if;
 if exists(select from jsonb_array_elements(days_data) d where jsonb_typeof(d)<>'array') then return null; end if;
 if city is null then
  custom_name:=nullif(btrim(p#>>'{city,name,vi}'),'');
  if custom_name is null then return null; end if;
 end if;

 -- A manually saved, unchanged itinerary keeps its existing link and visibility.
 select id into trip from public.itineraries i where i.user_id=o.user_id and i.id::text=p->>'savedTripId'
   and i.city_id is not distinct from city and i.custom_city_name is not distinct from custom_name
   and i.start_date is not distinct from (p->>'startDate')::date
   and i.duration=jsonb_array_length(days_data);
 if found then return trip; end if;

 select jsonb_agg(jsonb_build_object('kind',i.kind,'title',i.title,'total',i.total_price,
   'summary',left(coalesce(o.source->i.position->>'summary',''),1000)) order by i.position)
 into services from public.trip_order_items i where i.order_id=o.id and i.kind in ('hotel','flight','bus');
 meta:=jsonb_strip_nulls(jsonb_build_object('_tripOrigin',nullif(p->>'originId',''),
  '_tripStartDate',p->>'startDate','_tripServices',services));
 tours_data:=case when jsonb_typeof(p->'tours')='array' then p->'tours' else '[]'::jsonb end;
 select (idx-1)::int into first_day from jsonb_array_elements(days_data) with ordinality a(day,idx)
   where jsonb_array_length(day)>0 order by idx limit 1;
 if first_day is not null then
  days_data:=jsonb_set(days_data,array[first_day::text,'0'],(days_data->first_day->0)||meta);
 elsif jsonb_array_length(tours_data)>0 then
  tours_data:=jsonb_set(tours_data,'{0}',(tours_data->0)||meta);
 end if;
 select coalesce(jsonb_agg(h||jsonb_build_object('selected',true)),'[]'::jsonb) into stays
 from jsonb_array_elements(coalesce(p->'hotels','[]'::jsonb)) h where h->>'id'=p->>'selectedHotelId';

 insert into public.itineraries(user_id,city_id,custom_city_name,duration,start_date,budget,people,
  transport,prefs,days,hotels,tours,is_public)
 values(o.user_id,city,custom_name,jsonb_array_length(days_data),(p->>'startDate')::date,
  coalesce((p->>'budget')::bigint,0),coalesce((p->>'people')::int,1),coalesce(p->>'transport','walk'),
  coalesce(p->'prefs','[]'),days_data,stays,tours_data,false) returning id into trip;
 return trip;
end $$;
revoke all on function private.save_paid_itinerary(public.trip_orders) from public,anon,authenticated,service_role;

create or replace function private.link_paid_itinerary() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.saved_itinerary_id:=private.save_paid_itinerary(new);
 return new;
exception when others then
 -- Never roll back a valid bank allocation because an old snapshot is malformed.
 raise warning 'Could not save itinerary for trip order % (%)',new.id,sqlstate;
 return new;
end $$;
revoke all on function private.link_paid_itinerary() from public,anon,authenticated,service_role;
drop trigger if exists trip_save_paid_itinerary on public.trip_orders;
create trigger trip_save_paid_itinerary before update of state on public.trip_orders
 for each row when (new.state='paid' and old.state is distinct from 'paid')
 execute function private.link_paid_itinerary();
commit;
