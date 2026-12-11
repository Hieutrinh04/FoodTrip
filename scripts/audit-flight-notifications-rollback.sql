-- In-app Demo notices only; all flights, bookings and notices roll back.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create temporary table notification_checks(name text,passed boolean) on commit drop;
create function pg_temp.check_notice(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Flight notification audit failed: %',name; end if;
insert into notification_checks values(name,true); end $$;
do $audit$
declare customer uuid; stranger uuid; flight uuid; k jsonb; paid jsonb; events jsonb; key uuid:=gen_random_uuid();
  at timestamptz:=now()+interval '270 days'+random()*interval '1 hour';
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  select id into strict stranger from auth.users where email='bus-demo-03@foodtrip.example.test';
  insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('SGN','HPH',at,at+interval '2 hours',700000) returning id into flight;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  k:=public.flight_demo_reserve_seats(flight,null,array['Demo notification rollback'],'0900000000',key,700000,array[72],null);
  perform public.flight_demo_reserve_seats(flight,null,array['Demo notification rollback'],'0900000000',key,700000,array[72],null);
  events:=public.flight_demo_notifications((k->>'id')::uuid);
  perform pg_temp.check_notice(jsonb_array_length(events)=1 and events->0->>'kind'='flight_demo.held','hold and retry produce one booking notice');
  perform pg_temp.check_notice(events->0->>'body' like '%FTD-%' and events->0->>'body' like '%SGN → HPH%','notice identifies exact booking and route');
  perform pg_temp.check_notice(events::text not like '%0900000000%' and events::text not like '%Demo notification rollback%','notice omits passenger name and phone');
  perform pg_temp.check_notice((select bool_and(link='/flights/ticket/'||(k->>'id') and email_status='skipped' and email_error='demo-in-app-only') from public.notifications where ref=k->>'id'),'notice links ticket and stays out of email queue');
  paid:=public.flight_demo_confirm((k->>'id')::uuid);
  perform public.flight_demo_confirm((k->>'id')::uuid);
  perform pg_temp.check_notice(jsonb_array_length(public.flight_demo_notifications((k->>'id')::uuid))=2,'payment retries do not duplicate notice');
  perform public.flight_demo_cancel_checked((k->>'id')::uuid,paid->>'state_token');
  perform public.flight_demo_cancel_checked((k->>'id')::uuid,paid->>'state_token');
  events:=public.flight_demo_notifications((k->>'id')::uuid);
  perform pg_temp.check_notice(jsonb_array_length(events)=3 and events->2->>'kind'='flight_demo.refunded' and events->2->>'body' like '%700.000đ Demo%','paid cancellation produces one exact Demo refund notice');
  perform set_config('request.jwt.claim.sub',stranger::text,true);
  begin perform public.flight_demo_notifications((k->>'id')::uuid);raise exception 'Unexpected private notification access';
  exception when insufficient_privilege then perform pg_temp.check_notice(true,'another user cannot read ticket notifications'); end;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  k:=public.flight_demo_reserve_seats(flight,null,array['Demo unpaid notification'],'0900000000',gen_random_uuid(),700000,array[72],null);
  perform public.flight_demo_cancel_checked((k->>'id')::uuid,k->>'state_token');
  events:=public.flight_demo_notifications((k->>'id')::uuid);
  perform pg_temp.check_notice(jsonb_array_length(events)=2 and events->1->>'kind'='flight_demo.cancelled','unpaid cancellation never claims a refund');
  k:=public.flight_demo_reserve_seats(flight,null,array['Demo expiry notification'],'0900000000',gen_random_uuid(),700000,array[72],null);
  update public.flight_demo_bookings set hold_until=clock_timestamp()-interval '1 second' where id=(k->>'id')::uuid;
  perform private.flight_demo_expire();perform private.flight_demo_expire();
  events:=public.flight_demo_notifications((k->>'id')::uuid);
  perform pg_temp.check_notice(jsonb_array_length(events)=2 and events->1->>'kind'='flight_demo.expired','expiry produces one notice and no duplicates on refresh');
  perform pg_temp.check_notice(exists(select 1 from cron.job where jobname='ft-expire-flight-demo-holds' and active),'background expiry job is active without an open ticket page');
end $audit$;
select * from notification_checks;
rollback;
