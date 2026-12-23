begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create or replace function public.admin_runtime_status() returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_jobs jsonb:='[]'; v_name text; v_active boolean; v_failures bigint;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  foreach v_name in array array['ft-expire-unpaid-bookings','ft-expire-tour-requests','ft-daily-reminders',
    'ft-send-emails','ft-review-invites','ft-purge-search-cache','ft-purge-live-locations',
    'ft-team-reminders','ft-keep-assistant-awake','ft-expire-bus-holds','ft-refresh-simulated-buses',
    'ft-refresh-tour-schedules','ft-expire-flight-demo-holds'] loop
    v_active:=false; v_failures:=0;
    if to_regclass('cron.job') is not null then
      execute 'select coalesce(bool_or(active),false) from cron.job where jobname=$1' into v_active using v_name;
      if to_regclass('cron.job_run_details') is not null then
        execute 'select count(*) from cron.job_run_details r join cron.job j on j.jobid=r.jobid
          where j.jobname=$1 and r.status=$2 and r.start_time>now()-interval ''24 hours'''
          into v_failures using v_name,'failed';
      end if;
    end if;
    v_jobs:=v_jobs||jsonb_build_array(jsonb_build_object('name',v_name,'active',v_active,'failures',v_failures));
  end loop;
  return jsonb_build_object('mock_payments',public.sepay_mock_enabled(),
    'live_rooms',to_regprocedure('public.live_trip_state(uuid)') is not null,
    'bookable_properties',(select count(*) from public.properties where active and inventory_enabled),
    'published_tours',(select count(*) from public.tours t join public.tour_operators o on o.id=t.operator_id where t.published and o.status='approved'),
    'payment_modes',jsonb_build_object(
      'hotel_small_transfer',exists(select 1 from private.settings where key='demo_hotel_transfer_divisor' and value='1000'),
      'flight_demo_bank',exists(select 1 from private.settings where key='demo_flight_bank' and value='true'),
      'flight_inventory','demo'),
    'bus_operators',(select count(*) from public.bus_operators where status='approved'),
    'upcoming_bus_trips',(select count(*) from public.bus_trips b join public.bus_routes r on r.id=b.route_id
      join public.bus_operators o on o.id=r.operator_id where b.status='open' and b.departs_at>now() and r.published and o.status='approved'),
    'upcoming_tour_departures',(select count(*) from public.tour_departures d join public.tours t on t.id=d.tour_id
      join public.tour_operators o on o.id=t.operator_id where d.starts_at>now() and d.status='open' and t.published and o.status='approved'),
    'jobs',v_jobs);
end $$;
revoke all on function public.admin_runtime_status() from public,anon;
grant execute on function public.admin_runtime_status() to authenticated;

notify pgrst,'reload schema';
commit;
