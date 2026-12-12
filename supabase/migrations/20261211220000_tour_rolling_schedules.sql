begin;
set local lock_timeout='5s';
set local statement_timeout='120s';

-- A closed slot remains occupied: automatic renewal must never reopen it.
create unique index tour_departures_slot_unique on public.tour_departures(tour_id,starts_at);
create table private.tour_schedule_rules (
  tour_id uuid primary key references public.tours(id),
  enabled boolean not null default true,
  departure_time time not null,
  weekdays int[] not null check(cardinality(weekdays) between 1 and 7 and weekdays<@array[1,2,3,4,5,6,7] and array_position(weekdays,null) is null),
  duration_minutes int not null check(duration_minutes between 30 and 43200),
  capacity int not null check(capacity between 1 and 500),
  price bigint not null check(price between 1000 and 100000000),
  window_days int not null default 60 check(window_days between 7 and 90),
  notice_hours int not null default 24 check(notice_hours between 1 and 168),
  source_departure_id uuid references public.tour_departures(id),
  updated_at timestamptz not null default now(),
  last_generated_at timestamptz,
  generated_until date
);
alter table private.tour_schedule_rules enable row level security;
revoke all on private.tour_schedule_rules from public,anon,authenticated;

create function private.refresh_tour_schedule(p_tour uuid) returns int
language plpgsql security definer set search_path='' as $$
declare r private.tour_schedule_rules; day date; slot timestamptz; n int:=0; added int;
begin
  perform 1 from public.tours t join public.tour_operators o on o.id=t.operator_id
    where t.id=p_tour and t.published and o.status='approved' for update of t;
  if not found then return 0; end if;
  select * into r from private.tour_schedule_rules where tour_id=p_tour for update;
  if r.tour_id is null or not r.enabled then return 0; end if;
  for day in select generate_series((now() at time zone 'Asia/Ho_Chi_Minh')::date,
    (now() at time zone 'Asia/Ho_Chi_Minh')::date+r.window_days,interval '1 day')::date loop
    continue when not(extract(isodow from day)::int=any(r.weekdays));
    slot:=(day+r.departure_time) at time zone 'Asia/Ho_Chi_Minh';
    continue when slot<=now()+make_interval(hours=>r.notice_hours);
    insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price,guide_id)
      values(p_tour,slot,slot+make_interval(mins=>r.duration_minutes),r.capacity,r.price,null)
      on conflict(tour_id,starts_at) do nothing;
    get diagnostics added=row_count; n:=n+added;
  end loop;
  update private.tour_schedule_rules set last_generated_at=now(),
    generated_until=(now() at time zone 'Asia/Ho_Chi_Minh')::date+r.window_days where tour_id=p_tour;
  return n;
end $$;
revoke all on function private.refresh_tour_schedule(uuid) from public,anon,authenticated,service_role;

create function private.refresh_tour_schedules() returns jsonb
language plpgsql security definer set search_path='' as $$
declare r record; n int:=0; tours int:=0;
begin
  perform pg_advisory_xact_lock(hashtextextended('foodtrip:tour-schedules',0));
  for r in select s.tour_id from private.tour_schedule_rules s join public.tours t on t.id=s.tour_id
    join public.tour_operators o on o.id=t.operator_id where s.enabled and t.published and o.status='approved' order by s.tour_id loop
    n:=n+private.refresh_tour_schedule(r.tour_id);tours:=tours+1;
  end loop;
  return jsonb_build_object('tours',tours,'created',n);
end $$;
revoke all on function private.refresh_tour_schedules() from public,anon,authenticated,service_role;

create function public.tour_schedule_config(p_tour uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t public.tours; sample jsonb;
begin
  select * into t from public.tours where id=p_tour;
  if t.id is null or not(public.is_admin() or public.tour_can_manage(t.operator_id)) then raise exception 'not-your-operator' using errcode='42501'; end if;
  select jsonb_build_object('departure_time',(d.starts_at at time zone 'Asia/Ho_Chi_Minh')::time,
    'duration_minutes',round(extract(epoch from(d.ends_at-d.starts_at))/60),'capacity',d.capacity,'price',d.price)
    into sample from public.tour_departures d where d.tour_id=p_tour order by d.starts_at desc,d.id limit 1;
  return jsonb_build_object('rule',(select to_jsonb(r) from private.tour_schedule_rules r where r.tour_id=p_tour),'template',sample);
end $$;
create function public.tour_save_schedule(p_tour uuid,p_enabled boolean,p_time time,p_weekdays int[],p_minutes int,p_capacity int,p_price bigint,p_window int default 60,p_notice int default 24) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t public.tours; days int[]; n int;
begin
  select * into t from public.tours where id=p_tour for update;
  if t.id is null or not(public.is_admin() or public.tour_can_manage(t.operator_id)) then raise exception 'not-your-operator' using errcode='42501'; end if;
  select array_agg(distinct d order by d) into days from unnest(p_weekdays) d;
  if p_enabled is null or p_time is null or days is null or cardinality(days) not between 1 and 7
    or not(days<@array[1,2,3,4,5,6,7]) or array_position(days,null) is not null
    or p_minutes is null or p_minutes not between 30 and 43200 or p_capacity is null or p_capacity not between 1 and 500
    or p_price is null or p_price not between 1000 and 100000000 or p_window is null or p_window not between 7 and 90
    or p_notice is null or p_notice not between 1 and 168 then raise exception 'invalid-schedule' using errcode='22023'; end if;
  insert into private.tour_schedule_rules(tour_id,enabled,departure_time,weekdays,duration_minutes,capacity,price,window_days,notice_hours)
    values(p_tour,p_enabled,p_time,days,p_minutes,p_capacity,p_price,p_window,p_notice)
    on conflict(tour_id) do update set enabled=excluded.enabled,departure_time=excluded.departure_time,weekdays=excluded.weekdays,
      duration_minutes=excluded.duration_minutes,capacity=excluded.capacity,price=excluded.price,window_days=excluded.window_days,
      notice_hours=excluded.notice_hours,updated_at=now();
  n:=private.refresh_tour_schedule(p_tour);
  perform public.admin_log('tour.schedule_saved','tours',p_tour::text,jsonb_build_object('enabled',p_enabled,'created',n));
  return public.tour_schedule_config(p_tour)||jsonb_build_object('created',n);
end $$;
create function public.tour_refresh_schedule(p_tour uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n int;
begin
  if not exists(select 1 from public.tours t where t.id=p_tour and (public.is_admin() or public.tour_can_manage(t.operator_id))) then raise exception 'not-your-operator' using errcode='42501'; end if;
  n:=private.refresh_tour_schedule(p_tour);
  return public.tour_schedule_config(p_tour)||jsonb_build_object('created',n);
end $$;
create function public.admin_refresh_tour_schedules() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return private.refresh_tour_schedules();
end $$;
revoke all on function public.tour_schedule_config(uuid),public.tour_save_schedule(uuid,boolean,time,int[],int,int,bigint,int,int),public.tour_refresh_schedule(uuid),public.admin_refresh_tour_schedules() from public,anon;
grant execute on function public.tour_schedule_config(uuid),public.tour_save_schedule(uuid,boolean,time,int[],int,int,bigint,int,int),public.tour_refresh_schedule(uuid),public.admin_refresh_tour_schedules() to authenticated;

-- Existing published programmes: retain historical weekdays, time and latest
-- fare/capacity/duration. No automatic guide assignment or changes to old rows.
insert into private.tour_schedule_rules(tour_id,departure_time,weekdays,duration_minutes,capacity,price,source_departure_id)
select t.id,(d.starts_at at time zone 'Asia/Ho_Chi_Minh')::time,
  (select array_agg(distinct extract(isodow from x.starts_at at time zone 'Asia/Ho_Chi_Minh')::int order by extract(isodow from x.starts_at at time zone 'Asia/Ho_Chi_Minh')::int)
    from public.tour_departures x where x.tour_id=t.id and x.status='open' and x.starts_at>=d.starts_at-interval '28 days'),
  round(extract(epoch from(d.ends_at-d.starts_at))/60)::int,d.capacity,d.price,d.id
from public.tours t join public.tour_operators o on o.id=t.operator_id
cross join lateral(select * from public.tour_departures x where x.tour_id=t.id and x.status='open' order by x.starts_at desc,x.id limit 1) d
where t.published and o.status='approved' and d.ends_at>d.starts_at
  and extract(epoch from(d.ends_at-d.starts_at))/60 between 30 and 43200
on conflict(tour_id) do nothing;
select private.refresh_tour_schedules();
select cron.schedule('ft-refresh-tour-schedules','15 17 * * *','select private.refresh_tour_schedules()');

-- Date-scoped inventory avoids the 500-row discovery limit for later trips.
create function public.tour_catalog_for_dates(p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if p_from is null or p_to is null or p_to<p_from or p_to>p_from+92 then raise exception 'invalid-dates' using errcode='22023'; end if;
  return coalesce((select jsonb_agg(to_jsonb(q)||private.review_summary('tour',q.tour_id::text) order by q.starts_at,q.id) from(
    select d.id,t.id as tour_id,d.starts_at,d.ends_at,d.price,d.capacity,t.title,t.description,t.destination,t.meeting_point,
      o.name as operator_name,t.summary,coalesce(t.cover_url,t.gallery[1]) as cover_url,t.highlights[1:3] as highlights,t.transport,
      public.tour_seats_left(d.id) as available,public.tour_pricing_json(t.id) as pricing,public.tour_payment_options(o.id) as payment
    from public.tour_departures d join public.tours t on t.id=d.tour_id join public.tour_operators o on o.id=t.operator_id
    where d.status='open' and d.starts_at>now() and t.published and o.status='approved'
      and d.starts_at>=(p_from::timestamp at time zone 'Asia/Ho_Chi_Minh')
      and d.starts_at<((p_to+1)::timestamp at time zone 'Asia/Ho_Chi_Minh')
  )q),'[]'::jsonb);
end $$;
revoke all on function public.tour_catalog_for_dates(date,date) from public;
grant execute on function public.tour_catalog_for_dates(date,date) to anon,authenticated;
notify pgrst,'reload schema';
commit;
