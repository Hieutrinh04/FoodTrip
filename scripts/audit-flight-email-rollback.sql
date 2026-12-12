-- No HTTP/provider call. All auth changes, fixtures and queue writes roll back.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create temporary table flight_email_checks(name text,passed boolean) on commit drop;
create function pg_temp.check_flight_email(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Flight email audit failed: %',name; end if;
insert into flight_email_checks values(name,true); end $$;
do $audit$
declare customer uuid; stranger uuid; outbound uuid; inbound uuid; k jsonb; result jsonb;
  held public.notifications; paid public.notifications; refunded public.notifications;
  at timestamptz:=now()+interval '269 days'+random()*interval '1 hour';
begin
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test';
  select id into strict stranger from auth.users where email='bus-demo-03@foodtrip.example.test';
  perform pg_temp.check_flight_email(not private.flight_demo_email_allowed(customer),'Demo test account is suppressed');
  -- Uncommitted fixture only: concurrent email workers cannot see this address.
  update auth.users set email='flight-rollback@foodtrip.vn',email_confirmed_at=now(),raw_user_meta_data='{}' where id=customer;
  perform pg_temp.check_flight_email(private.flight_demo_email_allowed(customer),'verified normal-format fixture is eligible');
  insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('SGN','HPH',at,at+interval '2 hours',700000) returning id into outbound;
  insert into public.flight_demo_departures(origin,destination,departs_at,arrives_at,price) values('HPH','SGN',at+interval '2 days',at+interval '2 days 2 hours',800000) returning id into inbound;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  k:=public.flight_demo_reserve_seats(outbound,inbound,array['Private fixture A','Private fixture B'],'0900000000',gen_random_uuid(),3000000,array[72,71],array[8,7]);
  update public.notifications set email_claim_token=gen_random_uuid(),email_claimed_at=now() where ref=k->>'id' and kind='flight_demo.held' returning * into held;
  perform pg_temp.check_flight_email(held.email_status='pending','new eligible hold is queued');
  result:=public.notification_email_flight_context(held.id,held.email_claim_token);
  perform pg_temp.check_flight_email(result#>'{context,legs,0,seats}'='["12F","12E"]'::jsonb and result#>'{context,legs,1,seats}'='["2B","2A"]'::jsonb,'email uses final selected seats in passenger order on both legs');
  perform pg_temp.check_flight_email(result::text not like '%Private fixture%' and result::text not like '%0900000000%','email context excludes names and phone');
  perform public.flight_demo_confirm((k->>'id')::uuid);
  perform pg_temp.check_flight_email(public.notification_email_flight_context(held.id,held.email_claim_token)->>'skipped'='flight-state-superseded','old hold instructions are suppressed after payment');
  update public.notifications set email_claim_token=gen_random_uuid(),email_claimed_at=now() where ref=k->>'id' and kind='flight_demo.paid' returning * into paid;
  perform pg_temp.check_flight_email(public.notification_email_flight_context(paid.id,paid.email_claim_token)#>>'{context,payment_status}'='paid','payment receipt uses canonical paid state');
  perform public.flight_demo_cancel((k->>'id')::uuid);
  update public.notifications set email_claim_token=gen_random_uuid(),email_claimed_at=now() where ref=k->>'id' and kind='flight_demo.refunded' returning * into refunded;
  result:=public.notification_email_flight_context(refunded.id,refunded.email_claim_token);
  perform pg_temp.check_flight_email(result#>>'{context,payment_status}'='refunded' and (result#>>'{context,refund_amount}')::int=3000000,'combined cancellation refund has exact amount');
  perform pg_temp.check_flight_email(public.notification_email_flight_context(paid.id,paid.email_claim_token)#>>'{context,payment_status}'='refunded','historical receipt includes current refund state');
  update auth.users set email_confirmed_at=null where id=customer;
  perform pg_temp.check_flight_email(public.notification_email_flight_context(refunded.id,refunded.email_claim_token)->>'skipped'='recipient-unverified-or-test','recipient verification is rechecked before send');
  update auth.users set email_confirmed_at=now() where id=customer;
  update public.notifications set user_id=stranger where id=refunded.id;
  perform pg_temp.check_flight_email(public.notification_email_flight_context(refunded.id,refunded.email_claim_token)->>'skipped'='flight-recipient-mismatch','notice cannot expose another customer booking');
  k:=public.flight_demo_reserve_seats(outbound,null,array['Private fixture C'],'0900000000',gen_random_uuid(),700000,array[72],null);
  perform public.flight_demo_cancel((k->>'id')::uuid);
  perform pg_temp.check_flight_email(exists(select 1 from public.notifications where ref=k->>'id' and kind='flight_demo.cancelled' and email_status='pending'),'unpaid cancellation queues without refund claim');
  k:=public.flight_demo_reserve_seats(outbound,null,array['Private fixture D'],'0900000000',gen_random_uuid(),700000,array[72],null);
  update public.flight_demo_bookings set hold_until=clock_timestamp()-interval '1 second' where id=(k->>'id')::uuid;
  perform private.flight_demo_expire();
  perform pg_temp.check_flight_email(exists(select 1 from public.notifications where ref=k->>'id' and kind='flight_demo.expired' and email_status='pending'),'expired hold queues correct terminal state');
end $audit$;
select * from flight_email_checks;
rollback;
