begin;
set local lock_timeout='5s';
create table private.bus_demo_stops(slug text primary key,name text not null,lat double precision not null,lng double precision not null);
revoke all on private.bus_demo_stops from public,anon,authenticated,service_role;
insert into private.bus_demo_stops values
('ha-tien','Hà Tiên',10.383,104.488),
('chau-doc','Châu Đốc',10.705,105.117),
('rach-gia','Rạch Giá',10.012,105.081),
('ca-mau','Cà Mau',9.177,105.15),
('soc-trang','Sóc Trăng',9.603,105.98),
('bac-lieu','Bạc Liêu',9.285,105.724),
('tra-vinh','Trà Vinh',9.935,106.345),
('vinh-long','Vĩnh Long',10.254,105.972),
('ben-tre','Bến Tre',10.241,106.376),
('my-tho','Mỹ Tho',10.36,106.36),
('long-xuyen','Long Xuyên',10.386,105.435),
('cao-lanh','Cao Lãnh',10.46,105.633),
('can-tho','Cần Thơ',10.045,105.747),
('phu-quoc','Phú Quốc',10.29,103.984),
('con-dao-pier','Côn Đảo',8.683,106.609),
('ho-chi-minh-city','TP. Hồ Chí Minh',10.823,106.63),
('tay-ninh','Tây Ninh',11.31,106.098),
('ba-ria','Bà Rịa',10.496,107.168),
('ho-tram','Hồ Tràm',10.48,107.42),
('vung-tau','Vũng Tàu',10.346,107.084),
('bao-loc','Bảo Lộc',11.548,107.807),
('gia-nghia','Gia Nghĩa',12.004,107.69),
('buon-ma-thuot','Buôn Ma Thuột',12.667,108.05),
('pleiku','Pleiku',13.983,108),
('kon-tum','Kon Tum',14.35,108),
('da-lat','Đà Lạt',11.94,108.458),
('phan-thiet','Phan Thiết',10.929,108.102),
('mui-ne','Mũi Né',10.933,108.287),
('phan-rang','Phan Rang',11.565,108.988),
('cam-ranh','Cam Ranh',11.921,109.159),
('nha-trang','Nha Trang',12.239,109.197),
('tuy-hoa','Tuy Hoà',13.096,109.3),
('quy-nhon','Quy Nhơn',13.782,109.22),
('quang-ngai','Quảng Ngãi',15.12,108.8),
('ly-son','Lý Sơn',15.38,109.12),
('tam-ky','Tam Kỳ',15.573,108.474),
('hoi-an','Hội An',15.88,108.338),
('da-nang','Đà Nẵng',16.054,108.202),
('hue','Huế',16.464,107.591),
('dong-ha','Đông Hà',16.816,107.1),
('quang-tri','Quảng Trị',16.75,107.19),
('dong-hoi','Đồng Hới',17.468,106.622),
('phong-nha','Phong Nha',17.59,106.283),
('ha-tinh','Hà Tĩnh',18.343,105.906),
('vinh','Vinh',18.68,105.681),
('thanh-hoa','Thanh Hoá',19.807,105.776),
('sam-son','Sầm Sơn',19.735,105.903),
('ninh-binh','Ninh Bình',20.251,105.975),
('tam-coc','Tam Cốc',20.215,105.937),
('nam-dinh','Nam Định',20.42,106.168),
('hai-phong','Hải Phòng',20.845,106.688),
('cat-ba','Cát Bà',20.727,107.048),
('ha-long','Hạ Long',20.96,107.043),
('mong-cai','Móng Cái',21.524,107.966),
('lang-son','Lạng Sơn',21.853,106.761),
('cao-bang','Cao Bằng',22.666,106.258),
('hanoi','Hà Nội',21.028,105.854),
('ha-giang','Hà Giang',22.823,104.984),
('dong-van','Đồng Văn',23.278,105.362),
('meo-vac','Mèo Vạc',23.162,105.408),
('lao-cai','Lào Cai',22.486,103.975),
('sapa','Sa Pa',22.336,103.844),
('bac-ha','Bắc Hà',22.536,104.29),
('mai-chau','Mai Châu',20.664,105.084),
('moc-chau','Mộc Châu',20.849,104.637),
('son-la','Sơn La',21.327,103.914),
('dien-bien-phu','Điện Biên Phủ',21.386,103.017);
create table private.bus_demo_coverage(from_stop text references private.bus_demo_stops(slug),to_stop text references private.bus_demo_stops(slug),route_id uuid not null references public.bus_routes(id) on delete cascade,vehicle_id uuid not null references public.bus_vehicles(id),price bigint not null,primary key(from_stop,to_stop));
revoke all on private.bus_demo_coverage from public,anon,authenticated,service_role;

-- Only the existing, explicitly provisioned normal Demo partners participate.
-- Search persists four departures for the requested day, never a year-wide
-- cross product of stops, dates and seat maps. Paused inventory stays paused.
create function private.ensure_bus_demo_day(p_from text,p_to text,p_day date) returns void
language plpgsql security definer set search_path='' as $$
declare a private.bus_demo_stops; b private.bus_demo_stops; link private.bus_demo_coverage;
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
    select 1 from unnest(array['06:00'::time,'12:00'::time,'18:00'::time,'23:45'::time]) s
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
  foreach slot in array array['06:00'::time,'12:00'::time,'18:00'::time,'23:45'::time] loop
    depart:=(p_day+slot) at time zone 'Asia/Ho_Chi_Minh';
    if depart<=now()+interval '15 minutes' then continue; end if;
    insert into public.bus_trips(route_id,vehicle_id,departs_at,price,layout,seat_count)
      values(route.id,coach.id,depart,link.price,coach.layout,coach.seat_count)
      on conflict(route_id,departs_at) do nothing;
  end loop;
end $$;
revoke all on function private.ensure_bus_demo_day(text,text,date) from public,anon,authenticated,service_role;

alter function public.bus_search(text,text,date) rename to bus_search_existing;
alter function public.bus_search_existing(text,text,date) set schema private;
revoke all on function private.bus_search_existing(text,text,date) from public,anon,authenticated,service_role;
create function public.bus_search(p_from text,p_to text,p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform private.ensure_bus_demo_day(p_from,p_to,p_date);
  return private.bus_search_existing(p_from,p_to,p_date);
end $$;
revoke all on function public.bus_search(text,text,date) from public;
grant execute on function public.bus_search(text,text,date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
