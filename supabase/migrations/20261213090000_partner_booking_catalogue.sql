-- Only registered, active partners with room inventory can accept new bookings.
-- Existing orders remain readable, refundable and idempotently retrievable.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
create or replace function public.hotel_takes_bookings(p_hotel text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.properties p where p.hotel_place_id=p_hotel and p.active and p.inventory_enabled
  and exists(select 1 from public.property_managers m where m.property_id=p.id and m.role='owner')
  and exists(select 1 from public.room_inventory r where r.property_id=p.id and r.active and r.quantity>0 and r.nightly_price>0))
$$;
revoke all on function public.hotel_takes_bookings(text) from public,anon;
grant execute on function public.hotel_takes_bookings(text) to authenticated;
create or replace function public.hotel_booking_status(p_ids text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('hotel_place_id', p.hotel_place_id, 'name', p.name, 'address', p.address,
    'photo_url', p.photo_url, 'gallery', to_jsonb(p.gallery), 'lat', p.lat, 'lng', p.lng, 'description', p.description,
    'property_type', p.property_type, 'star_rating', p.star_rating, 'amenities', to_jsonb(p.amenities),
    'check_in_time', to_char(p.check_in_time, 'HH24:MI'), 'check_out_time', to_char(p.check_out_time, 'HH24:MI'),
    'cancellation_policy', p.cancellation_policy, 'house_rules', p.house_rules, 'is_demo', p.hotel_place_id like 'ft-demo-%', 'price_from', (select min(r.nightly_price) from public.room_inventory r where r.property_id=p.id and r.active)) || private.review_summary('stay', p.hotel_place_id)), '[]'::jsonb)
  from public.properties p
  where p.hotel_place_id = any(coalesce(p_ids[1:300], '{}')) and public.hotel_takes_bookings(p.hotel_place_id)
$$;

create or replace function public.partner_hotels_near(p_lat double precision,p_lng double precision,p_radius_km double precision default 15)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) || private.review_summary('stay',q.id) order by q.distance_km,q.id),'[]'::jsonb) from (
  select * from (
   select p.hotel_place_id as id,p.name,p.address,p.city,p.lat,p.lng,p.photo_url,to_jsonb(p.gallery) as gallery,p.description,
    p.property_type,p.star_rating,to_jsonb(p.amenities) as amenities,p.cancellation_policy,p.hotel_place_id like 'ft-demo-%' as is_demo,
    (select min(r.nightly_price) from public.room_inventory r where r.property_id=p.id and r.active) as price_from,
    round((6371*2*asin(least(1::double precision,sqrt(power(sin(radians(p.lat-p_lat)/2),2)+cos(radians(p_lat))*cos(radians(p.lat))*power(sin(radians(p.lng-p_lng)/2),2)))))::numeric,2) as distance_km
   from public.properties p where public.hotel_takes_bookings(p.hotel_place_id) and p.lat is not null and p.lng is not null
  ) nearby where p_lat between -90 and 90 and p_lng between -180 and 180
   and distance_km <= least(greatest(coalesce(p_radius_km,15),1),50)
  order by distance_km,id limit 50
 ) q
$$;

create or replace function public.hotel_room_quote(p_hotel text,p_in date,p_out date,p_guests int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.properties; result jsonb;
begin
  select * into p from public.properties where hotel_place_id=p_hotel;
  if p.id is null or not public.hotel_takes_bookings(p_hotel) then return jsonb_build_object('managed',false,'rooms','[]'::jsonb); end if;
  if p_in is null or p_out is null or p_in < (now() at time zone 'Asia/Ho_Chi_Minh')::date
    or p_out<=p_in or p_out-p_in>30 or p_guests is null or p_guests not between 1 and 20 then raise exception 'invalid-dates'; end if;
  select coalesce(jsonb_agg(q),'[]'::jsonb) into result from (
    select r.id,r.name,r.capacity,sum(coalesce(c.nightly_price,r.nightly_price))::bigint as total_price,
      min(greatest(0,coalesce(c.quantity,r.quantity)-public.room_reserved(r.id,d::date)))::int as rooms_left
    from public.room_inventory r cross join generate_series(p_in,p_out-1,interval '1 day') d
    left join public.room_calendar c on c.room_id=r.id and c.stay_date=d::date
    where r.property_id=p.id and r.active and p.active and r.capacity>=p_guests
    group by r.id order by r.nightly_price,r.id
  ) q;
  return jsonb_build_object('managed',true,'rooms',result,
    'payment',jsonb_build_object('online',p.pay_online,'at_property',p.pay_at_property));
end $$;
revoke all on function public.hotel_room_quote(text,date,date,int) from public;
grant execute on function public.hotel_room_quote(text,date,date,int) to anon,authenticated;


create or replace function public.reserve_partner_room(p_room uuid,p_in date,p_out date,p_guests int,p_name text,p_phone text,p_email text,p_total bigint,p_key uuid,p_method text default 'online')
returns public.bookings language plpgsql security definer set search_path='' as $$
declare r public.room_inventory; p public.properties; b public.bookings;
begin
  if auth.uid() is null then raise exception 'login-required'; end if;
  if p_key is null or length(btrim(coalesce(p_name,''))) not between 2 and 150
    or length(coalesce(p_phone,''))>30 or length(coalesce(p_email,''))>320 then raise exception 'invalid-guest'; end if;
  if coalesce(p_method,'') not in ('online','at_property') then raise exception 'payment-method-unavailable'; end if;
  -- A hotel collecting at check-in needs a way to reach the guest.
  if p_method='at_property' and length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'))<9 then raise exception 'invalid-guest'; end if;
  select pr.* into p from public.properties pr join public.room_inventory ri on ri.property_id=pr.id where ri.id=p_room for share of pr;
  select * into r from public.room_inventory where id=p_room for update;
  if r.id is null or not coalesce(p.inventory_enabled,false) then raise exception 'room-unavailable'; end if;
  select * into b from public.bookings where user_id=auth.uid() and inventory_request_key=p_key;
  if b.id is not null then
    if (b.room_key,b.check_in,b.check_out,b.guests,b.payment_method) is distinct from (p_room::text,p_in,p_out,p_guests,p_method) then raise exception 'request-key-conflict'; end if;
    return b;
  end if;
  if not public.hotel_takes_bookings(p.hotel_place_id) then raise exception 'hotel-not-bookable'; end if;
  insert into public.bookings(user_id,hotel_place_id,hotel_name,room_key,room_name,price_per_night,
    check_in,check_out,nights,guests,total_price,guest_name,guest_phone,guest_email,payment_status,inventory_request_key,
    payment_method)
  values(auth.uid(),p.hotel_place_id,p.name,r.id::text,r.name,r.nightly_price,p_in,p_out,p_out-p_in,p_guests,p_total,
    btrim(p_name),nullif(btrim(p_phone),''),nullif(btrim(p_email),''),'pending',p_key,
    p_method) returning * into b;
  return b;
end $$;
revoke all on function public.reserve_partner_room(uuid,date,date,int,text,text,text,bigint,uuid,text) from public, anon;
grant execute on function public.reserve_partner_room(uuid,date,date,int,text,text,text,bigint,uuid,text) to authenticated;


-- Replace only the seeded area/landmark illustrations, preserving partner uploads.
update public.properties p set gallery=array[images.path]
from (values ('ft-demo-bienxanh','/media/stays/ft-demo-bienxanh.jpg'),
('ft-demo-buonmathuot-1','/media/stays/ft-demo-buonmathuot-1.jpg'),
('ft-demo-buonmathuot-2','/media/stays/ft-demo-buonmathuot-2.jpg'),
('ft-demo-cantho-1','/media/stays/ft-demo-cantho-1.jpg'),
('ft-demo-cantho-2','/media/stays/ft-demo-cantho-2.jpg'),
('ft-demo-cantho-3','/media/stays/ft-demo-cantho-3.jpg'),
('ft-demo-chaudoc-1','/media/stays/ft-demo-chaudoc-1.jpg'),
('ft-demo-chaudoc-2','/media/stays/ft-demo-chaudoc-2.jpg'),
('ft-demo-condao-1','/media/stays/ft-demo-condao-1.jpg'),
('ft-demo-condao-2','/media/stays/ft-demo-condao-2.jpg'),
('ft-demo-dalat-1','/media/stays/ft-demo-dalat-1.jpg'),
('ft-demo-dalat-2','/media/stays/ft-demo-dalat-2.jpg'),
('ft-demo-dalat-3','/media/stays/ft-demo-dalat-3.jpg'),
('ft-demo-danang-1','/media/stays/ft-demo-danang-1.jpg'),
('ft-demo-danang-2','/media/stays/ft-demo-danang-2.jpg'),
('ft-demo-danang-3','/media/stays/ft-demo-danang-3.jpg'),
('ft-demo-hagiang-1','/media/stays/ft-demo-hagiang-1.jpg'),
('ft-demo-hagiang-2','/media/stays/ft-demo-hagiang-2.jpg'),
('ft-demo-haiphong-1','/media/stays/ft-demo-haiphong-1.jpg'),
('ft-demo-haiphong-2','/media/stays/ft-demo-haiphong-2.jpg'),
('ft-demo-halong-1','/media/stays/ft-demo-halong-1.jpg'),
('ft-demo-halong-2','/media/stays/ft-demo-halong-2.jpg'),
('ft-demo-hanoi-1','/media/stays/ft-demo-hanoi-1.jpg'),
('ft-demo-hanoi-2','/media/stays/ft-demo-hanoi-2.jpg'),
('ft-demo-hanoi-3','/media/stays/ft-demo-hanoi-3.jpg'),
('ft-demo-hcmc-1','/media/stays/ft-demo-hcmc-1.jpg'),
('ft-demo-hcmc-2','/media/stays/ft-demo-hcmc-2.jpg'),
('ft-demo-hcmc-3','/media/stays/ft-demo-hcmc-3.jpg'),
('ft-demo-hoian-1','/media/stays/ft-demo-hoian-1.jpg'),
('ft-demo-hoian-2','/media/stays/ft-demo-hoian-2.jpg'),
('ft-demo-hoian-3','/media/stays/ft-demo-hoian-3.jpg'),
('ft-demo-hue-1','/media/stays/ft-demo-hue-1.jpg'),
('ft-demo-hue-2','/media/stays/ft-demo-hue-2.jpg'),
('ft-demo-hue-3','/media/stays/ft-demo-hue-3.jpg'),
('ft-demo-nhatrang-1','/media/stays/ft-demo-nhatrang-1.jpg'),
('ft-demo-nhatrang-2','/media/stays/ft-demo-nhatrang-2.jpg'),
('ft-demo-nhatrang-3','/media/stays/ft-demo-nhatrang-3.jpg'),
('ft-demo-ninhbinh-1','/media/stays/ft-demo-ninhbinh-1.jpg'),
('ft-demo-ninhbinh-2','/media/stays/ft-demo-ninhbinh-2.jpg'),
('ft-demo-ninhbinh-3','/media/stays/ft-demo-ninhbinh-3.jpg'),
('ft-demo-phanthiet-1','/media/stays/ft-demo-phanthiet-1.jpg'),
('ft-demo-phanthiet-2','/media/stays/ft-demo-phanthiet-2.jpg'),
('ft-demo-phanthiet-3','/media/stays/ft-demo-phanthiet-3.jpg'),
('ft-demo-phuquoc-1','/media/stays/ft-demo-phuquoc-1.jpg'),
('ft-demo-phuquoc-2','/media/stays/ft-demo-phuquoc-2.jpg'),
('ft-demo-phuquoc-3','/media/stays/ft-demo-phuquoc-3.jpg'),
('ft-demo-phuyen-1','/media/stays/ft-demo-phuyen-1.jpg'),
('ft-demo-phuyen-2','/media/stays/ft-demo-phuyen-2.jpg'),
('ft-demo-quangbinh-1','/media/stays/ft-demo-quangbinh-1.jpg'),
('ft-demo-quangbinh-2','/media/stays/ft-demo-quangbinh-2.jpg'),
('ft-demo-quynhon-1','/media/stays/ft-demo-quynhon-1.jpg'),
('ft-demo-quynhon-2','/media/stays/ft-demo-quynhon-2.jpg'),
('ft-demo-sapa-1','/media/stays/ft-demo-sapa-1.jpg'),
('ft-demo-sapa-2','/media/stays/ft-demo-sapa-2.jpg'),
('ft-demo-sapa-3','/media/stays/ft-demo-sapa-3.jpg'),
('ft-demo-vungtau-1','/media/stays/ft-demo-vungtau-1.jpg'),
('ft-demo-vungtau-2','/media/stays/ft-demo-vungtau-2.jpg')) as images(id,path)
where p.hotel_place_id=images.id and p.photo_url is null
 and not exists(select 1 from unnest(p.gallery) src where src !~ '^/media/(cities|tours)/');
notify pgrst,'reload schema';
commit;
