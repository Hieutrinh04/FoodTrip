-- Linked server verification. Synthetic bookings, closures and rule edits ROLLBACK.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create temporary table tour_schedule_audit(name text,passed boolean) on commit drop;
create function pg_temp.verify(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Tour schedule audit failed: %',name; end if;
insert into tour_schedule_audit values(name,true); end $$;
do $audit$
declare tid uuid; owner_id uuid; customer uuid; r private.tour_schedule_rules; d public.tour_departures; spare public.tour_departures; result jsonb; booking uuid; before_count int;
begin
  select t.id,m.user_id into strict tid,owner_id from public.tours t join private.tour_schedule_rules s on s.tour_id=t.id
    join public.tour_members m on m.operator_id=t.operator_id and m.role='owner'
    where t.published and s.enabled and jsonb_array_length(t.lodging_options)=0 order by t.id limit 1;
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select * into strict r from private.tour_schedule_rules where tour_id=tid;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'aal','aal1')::text,true);
  result:=public.tour_refresh_schedule(tid);
  perform pg_temp.verify((result->>'created')::int=0,'repeated refresh creates no duplicate departures');
  select * into strict d from public.tour_departures x where x.tour_id=tid and x.starts_at>now()+interval '3 days'
    and x.status='open' and not exists(select 1 from public.tour_reservations b where b.departure_id=x.id) order by x.starts_at limit 1;
  perform public.tour_update_departure(d.id,false,null);
  perform public.tour_refresh_schedule(tid);
  perform pg_temp.verify((select status='closed' from public.tour_departures where id=d.id),'closed departure is never reopened');
  select * into strict spare from public.tour_departures x where x.tour_id=tid and x.id<>d.id and x.starts_at>now()+interval '4 days'
    and x.status='open' and not exists(select 1 from public.tour_reservations b where b.departure_id=x.id) order by x.starts_at limit 1;
  perform public.tour_save_schedule(tid,false,r.departure_time,r.weekdays,r.duration_minutes,r.capacity,r.price,r.window_days,r.notice_hours);
  delete from public.tour_departures where id=spare.id;
  result:=public.tour_refresh_schedule(tid);
  perform pg_temp.verify((result->>'created')::int=0,'paused rules do not recreate a missing slot');
  result:=public.tour_save_schedule(tid,true,r.departure_time,r.weekdays,r.duration_minutes,r.capacity,r.price,r.window_days,r.notice_hours);
  perform pg_temp.verify((result->>'created')::int=1,'resuming fills exactly one missing slot');
  select * into strict spare from public.tour_departures where tour_id=tid and starts_at=spare.starts_at;
  perform pg_temp.verify(spare.price=r.price and spare.capacity=r.capacity and extract(epoch from(spare.ends_at-spare.starts_at))/60=r.duration_minutes,'generated fare, capacity and duration match rule');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  before_count:=public.tour_seats_left(spare.id);
  booking:=public.tour_reserve(spare.id,1,'Demo recurring rollback','0900000000',gen_random_uuid(),spare.price);
  perform pg_temp.verify(public.tour_seats_left(spare.id)=before_count-1,'customer reserves a generated departure');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform pg_temp.verify(exists(select 1 from public.tour_reservations where id=booking and status='requested'),'operator sees generated departure reservation');
  perform public.tour_set_reservation(booking,'confirmed','QA confirmed');
  perform public.tour_save_schedule(tid,true,r.departure_time,r.weekdays,r.duration_minutes,r.capacity+1,r.price+1000,r.window_days,r.notice_hours);
  perform pg_temp.verify((select price=spare.price and capacity=spare.capacity from public.tour_departures where id=spare.id),'rule edits do not alter booked departure fare or capacity');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.tour_my_reservations()) x where x->>'id'=booking::text and x->>'status'='confirmed'),'customer sees operator confirmation');
  perform public.tour_set_reservation(booking,'cancelled','QA rollback cleanup');
  perform pg_temp.verify(public.tour_seats_left(spare.id)=before_count,'cancellation restores capacity');
  perform pg_temp.verify(exists(select 1 from cron.job where jobname='ft-refresh-tour-schedules' and active and schedule='15 17 * * *'),'daily renewal job is active');
end $audit$;
select * from tour_schedule_audit;
rollback;
