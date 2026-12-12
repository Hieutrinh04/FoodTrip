begin;
set local lock_timeout='5s';
create table private.flight_demo_airports(iata text primary key,name text not null,lat double precision not null,lng double precision not null);
revoke all on private.flight_demo_airports from public,anon,authenticated,service_role;
insert into private.flight_demo_airports values
('HAN','Nội Bài',21.2212,105.8072),
('SGN','Tân Sơn Nhất',10.8188,106.6519),
('DAD','Đà Nẵng',16.0439,108.1994),
('CXR','Cam Ranh',11.9982,109.2194),
('DLI','Liên Khương',11.75,108.3669),
('HUI','Phú Bài',16.4015,107.7026),
('PQC','Phú Quốc',10.1698,103.9931),
('VCA','Cần Thơ',10.0851,105.7119),
('HPH','Cát Bi',20.8194,106.7247),
('VDO','Vân Đồn',21.1178,107.4144),
('VII','Vinh',18.7376,105.6708),
('THD','Thọ Xuân',19.9017,105.4678),
('VDH','Đồng Hới',17.515,106.5906),
('VCL','Chu Lai',15.4033,108.7058),
('UIH','Phù Cát',13.955,109.0422),
('TBB','Tuy Hoà',13.0496,109.3339),
('PXU','Pleiku',14.0045,108.0172),
('BMV','Buôn Ma Thuột',12.6683,108.12),
('VKG','Rạch Giá',9.958,105.1324),
('CAH','Cà Mau',9.1777,105.1778),
('VCS','Côn Đảo',8.7318,106.6329),
('DIN','Điện Biên',21.3975,103.0078);

-- Every listed airport pair is a Demo route. Persist only the requested day;
-- existing IDs, fare snapshots, capacity and held seats remain unchanged.
create or replace function public.flight_demo_search(p_from text,p_to text,p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a private.flight_demo_airports; b private.flight_demo_airports;
  departure timestamptz; slot time; minutes int; km double precision; fare bigint;
  slots time[]:=array['07:30'::time,'13:00'::time,'19:30'::time,'23:45'::time];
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
revoke all on function public.flight_demo_search(text,text,date) from public;
grant execute on function public.flight_demo_search(text,text,date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
