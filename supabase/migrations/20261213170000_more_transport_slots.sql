-- Keep all existing departure times and seat maps. Extra simulated slots
-- are generated lazily, under the existing route locks and booking cutoffs.
begin;
create or replace function private.ensure_bus_demo_day(p_from text,p_to text,p_day date) returns void
language plpgsql security definer set search_path='' as $$
declare
  slots constant time[]:=array['06:00'::time,'09:00'::time,'12:00'::time,'15:00'::time,'18:00'::time,'21:00'::time,'23:45'::time];
  a private.bus_demo_stops; b private.bus_demo_stops; link private.bus_demo_coverage;
  op public.bus_operators; coach public.bus_vehicles; route public.bus_routes;
  km double precision; duration int; fare bigint; depart timestamptz; slot time;
  today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if p_day is null or p_day<today or p_day>today+365 or p_from is not distinct from p_to then return; end if;
  select * into a from private.bus_demo_stops where slug=p_from;
  select * into b from private.bus_demo_stops where slug=p_to;
  if a.slug is null or b.slug is null then return; end if;
  select * into link from private.bus_demo_coverage where from_stop=p_from and to_stop=p_to;
  if link.route_id is not null and not exists(
    select 1 from unnest(slots) s
    where (p_day+s) at time zone 'Asia/Ho_Chi_Minh'>now()+interval '15 minutes'
      and not exists(select 1 from public.bus_trips t where t.route_id=link.route_id and t.departs_at=(p_day+s) at time zone 'Asia/Ho_Chi_Minh')
  ) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('bus-demo-coverage:'||p_from||':'||p_to,0));
  select * into link from private.bus_demo_coverage where from_stop=p_from and to_stop=p_to;
  if link.route_id is null then
    select o.* into op from public.bus_operators o join auth.users u on u.id=o.applicant_id
      where o.status='approved' and not o.is_simulated and o.name like 'Nhà xe Demo %'
      and u.email ~ '^bus-demo-[0-9]{2}@foodtrip[.]example[.]test$' and u.raw_user_meta_data ? 'foodtrip_bus_demo'
      and exists(select 1 from public.bus_members m where m.operator_id=o.id and m.user_id=u.id and m.role='owner')
      and exists(select 1 from public.bus_vehicles v where v.operator_id=o.id and v.active and v.seat_count>=10)
      order by md5(o.id::text||least(p_from,p_to)||greatest(p_from,p_to)) limit 1;
    if op.id is null then return; end if;
    select * into coach from public.bus_vehicles where operator_id=op.id and active and seat_count>=10 order by seat_count desc,id limit 1;
    km:=6371*2*asin(sqrt(least(1.0,power(sin(radians(b.lat-a.lat)/2),2)+cos(radians(a.lat))*cos(radians(b.lat))*power(sin(radians(b.lng-a.lng)/2),2))))*1.3;
    duration:=least(2880,greatest(30,ceil((km/50*60+30)/15)::int*15));
    fare:=least(1500000,greatest(90000,ceil((km*550+40000)/10000)::bigint*10000));
    insert into public.bus_routes(operator_id,from_stop,from_name,to_stop,to_name,pickup,dropoff,duration_minutes,free_cancel_hours,note,published)
      values(op.id,a.slug,a.name,b.slug,b.name,'Điểm đón Demo – '||a.name,'Điểm trả Demo – '||b.name,duration,24,
        'Tuyến thuộc tài khoản Demo FoodTrip. Giá và thời gian minh hoạ; hành trình qua đảo cần trung chuyển.',true) returning * into route;
    insert into public.bus_vehicles(operator_id,name,kind,layout,seat_count)
      values(op.id,'Demo toàn tuyến · '||a.name||' → '||b.name,coach.kind,coach.layout,coach.seat_count) returning * into coach;
    insert into private.bus_demo_coverage values(a.slug,b.slug,route.id,coach.id,fare) returning * into link;
  end if;
  select * into route from public.bus_routes where id=link.route_id;
  select * into coach from public.bus_vehicles where id=link.vehicle_id;
  if not coalesce(route.published,false) or not coalesce(coach.active,false)
    or not exists(select 1 from public.bus_operators where id=route.operator_id and status='approved') then return; end if;
  foreach slot in array slots loop
    depart:=(p_day+slot) at time zone 'Asia/Ho_Chi_Minh';
    if depart<=now()+interval '15 minutes' then continue; end if;
    insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
      values(route.id,coach.id,depart,link.price,coach.layout,coach.seat_count)
      on conflict(route_id,departs_at) do nothing;
  end loop;
end $$;
create or replace function public.flight_demo_search(p_from text,p_to text,p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a private.flight_demo_airports; b private.flight_demo_airports;
  departure timestamptz; slot time; minutes int; km double precision; fare bigint;
  slots time[]:=array['07:30'::time,'10:00'::time,'13:00'::time,'16:00'::time,'19:30'::time,'21:30'::time,'23:45'::time];
  today date:=(now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  p_from:=upper(btrim(p_from));p_to:=upper(btrim(p_to));
  select * into a from private.flight_demo_airports where iata=p_from;
  select * into b from private.flight_demo_airports where iata=p_to;
  if a.iata is null or b.iata is null or p_from=p_to then raise exception 'invalid-airports' using errcode='22023'; end if;
  if p_date is null or p_date<today or p_date>today+365 then raise exception 'invalid-flight-date' using errcode='22023'; end if;
  perform private.flight_demo_expire();
  if exists(select 1 from unnest(slots) s where (p_date+s) at time zone 'Asia/Ho_Chi_Minh'>now()+interval '30 minutes'
    and not exists(select 1 from public.flight_demo_departures f where f.origin=p_from and f.destination=p_to and f.departs_at=(p_date+s) at time zone 'Asia/Ho_Chi_Minh')) then
    km:=6371*2*asin(sqrt(least(1.0,power(sin(radians(b.lat-a.lat)/2),2)+cos(radians(a.lat))*cos(radians(b.lat))*power(sin(radians(b.lng-a.lng)/2),2))));
    minutes:=least(180,greatest(45,ceil((km/700*60+30)/5)::int*5));
    foreach slot in array slots loop
      departure:=(p_date+slot) at time zone 'Asia/Ho_Chi_Minh';
      if departure<=now()+interval '30 minutes' then continue; end if;
      fare:=least(2500000,greatest(650000,ceil((500000+km*500+case when slot='13:00'::time then 0 else 100000 end)/50000)::bigint*50000));
      insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price)
        values(p_from,p_to,departure,departure+make_interval(mins=>minutes),fare)
        on conflict(origin,destination,departs_at) do nothing;
    end loop;
  end if;
  return coalesce((select jsonb_agg(private.flight_demo_json(f) order by f.departs_at)
    from public.flight_demo_departures f where f.origin=p_from and f.destination=p_to
      and f.departs_at>now()+interval '30 minutes'
      and f.departs_at>=p_date::timestamp at time zone 'Asia/Ho_Chi_Minh'
      and f.departs_at<(p_date+1)::timestamp at time zone 'Asia/Ho_Chi_Minh'),'[]'::jsonb);
end $$;
commit;
