-- Linked Supabase server, synthetic payments only. All fixtures ROLLBACK.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create temporary table tour_sync_checks(name text,passed boolean) on commit drop;
create function pg_temp.verify(ok boolean,name text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Tour sync audit failed: %',name; end if;
insert into tour_sync_checks values(name,true); end $$;
do $audit$
declare source public.tour_departures; dep uuid; customer uuid; owner_id uuid; admin_id uuid;
  booking uuid; key uuid:=gen_random_uuid(); badkey uuid:=gen_random_uuid(); result jsonb; code text; token text; amount bigint; partial bigint; rejected boolean;
  tx bigint:=9200000000000000+floor(random()*1000000)::bigint;
begin
  select d.* into source from public.tour_departures d join public.tours t on t.id=d.tour_id
    join public.tour_operators o on o.id=t.operator_id join public.tour_members m on m.operator_id=o.id and m.role='owner'
    where t.published and o.status='approved' and o.pay_online and o.pay_direct and jsonb_array_length(t.lodging_options)=0
      and d.status='open' and d.starts_at>now()+interval '4 days' order by d.starts_at limit 1;
  if source.id is null then raise exception 'No eligible source tour'; end if;
  select m.user_id into strict owner_id from public.tours t join public.tour_members m on m.operator_id=t.operator_id and m.role='owner' where t.id=source.tour_id order by m.user_id limit 1;
  select id into strict customer from auth.users where email='bus-demo-02@foodtrip.example.test' and raw_user_meta_data ? 'foodtrip_bus_demo';
  select user_id into strict admin_id from public.admin_users limit 1;
  insert into public.tour_departures(tour_id,starts_at,ends_at,capacity,price)
    values(source.tour_id,now()+interval '6 days'+random()*interval '1 hour',now()+interval '6 days 4 hours',10,source.price) returning id into dep;
  amount:=source.price*2;partial:=amount/3;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',customer,'aal','aal1')::text,true);
  rejected:=false;
  begin
    perform public.tour_reserve_party_with_payment(dep,2,0,0,null,0,'Demo tour sync rollback','0900000000',badkey,amount,'unavailable');
  exception when sqlstate '22023' then rejected:=sqlerrm='payment-method-unavailable'; end;
  perform pg_temp.verify(rejected and not exists(select 1 from public.tour_reservations where request_key=badkey),'method failure leaves no booking or held seats');
  booking:=public.tour_reserve_party_with_payment(dep,2,0,0,null,0,'Demo tour sync rollback','0900000000',key,amount,'online');
  perform pg_temp.verify(public.tour_request_for_key(key)=booking,'lost response can recover the committed request');
  perform pg_temp.verify(public.tour_reserve_party_with_payment(dep,2,0,0,null,0,'Demo tour sync rollback','0900000000',key,amount,'online')=booking,'retry returns the same reservation');
  perform pg_temp.verify(public.tour_seats_left(dep)=8,'two seats held once');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform pg_temp.verify(public.tour_request_for_key(key) is null,'request lookup is private to customer');
  perform public.tour_set_reservation(booking,'confirmed','QA confirm');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.tour_my_reservations()) r where r->>'id'=booking::text and r->>'status'='confirmed' and (r->>'online_payment')::boolean),'customer sees operator confirmation and online method');
  select payment_code into code from public.tour_reservations where id=booking;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',partial,'content',code,'transferType','in','accountNumber','QA-TOUR-SYNC-ROLLBACK'),'QA-TOUR-SYNC-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='underpaid','partial payment remains unpaid');
  rejected:=false;
  begin perform public.tour_choose_payment(booking,'direct');
  exception when sqlstate '22023' then rejected:=sqlerrm='payment-in-progress'; end;
  perform pg_temp.verify(rejected,'partial transfer blocks switching to direct payment');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx,'transferAmount',partial,'content',code,'transferType','in','accountNumber','QA-TOUR-SYNC-ROLLBACK'),'QA-TOUR-SYNC-ROLLBACK',false);
  perform pg_temp.verify((result->>'duplicate')::boolean,'duplicate transfer does not credit twice');
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx+1,'transferAmount',amount-partial,'content',code,'transferType','in','accountNumber','QA-TOUR-SYNC-ROLLBACK'),'QA-TOUR-SYNC-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='paid','top up confirms the full payment');
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform pg_temp.verify((select payment_status='paid' and total_price=amount from public.tour_reservations where id=booking),'operator sees full payment and correct total');
  perform public.tour_set_reservation(booking,'cancelled','QA operator cancellation');
  perform pg_temp.verify(public.tour_seats_left(dep)=10,'operator cancellation releases seats');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  select r->>'refund_token' into token from jsonb_array_elements(public.admin_tour_refunds()) r where r->>'id'=booking::text;
  rejected:=false;
  begin perform public.admin_complete_tour_refund_checked(booking,'QA MISSING BANK',token);
  exception when sqlstate '22023' then rejected:=sqlerrm='refund-account-required'; end;
  perform pg_temp.verify(rejected,'refund cannot be completed without a bank account');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform public.tour_set_refund_account(booking,'QA BANK','0123456789','DEMO QA');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  rejected:=false;
  begin perform public.admin_complete_tour_refund_checked(booking,'QA STALE BANK',token);
  exception when sqlstate '22023' then rejected:=sqlerrm='refund-changed'; end;
  perform pg_temp.verify(rejected,'changed refund account invalidates an old confirmation');
  select r->>'refund_token' into token from jsonb_array_elements(public.admin_tour_refunds()) r where r->>'id'=booking::text;
  perform public.admin_complete_tour_refund_checked(booking,'QA TOUR SYNC REFUNDED',token);
  perform public.admin_complete_tour_refund_checked(booking,'QA RETRY',token);
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.tour_my_reservations()) r where r->>'id'=booking::text and r->>'payment_status'='refunded'),'customer sees completed refund');
  perform pg_temp.verify((select refund_reference='QA TOUR SYNC REFUNDED' from public.tour_reservations where id=booking),'retry preserves original refund reference');
  booking:=public.tour_reserve_party_with_payment(dep,2,0,0,null,0,'Demo partial refund rollback','0900000000',gen_random_uuid(),amount,null);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform public.tour_set_reservation(booking,'confirmed','QA partial confirm');
  select payment_code into code from public.tour_reservations where id=booking;
  result:=public.apply_sepay_transfer(jsonb_build_object('id',tx+2,'transferAmount',partial,'content',code,'transferType','in','accountNumber','QA-TOUR-SYNC-ROLLBACK'),'QA-TOUR-SYNC-ROLLBACK',false);
  perform pg_temp.verify(result->>'outcome'='underpaid','default payment method accepts partial online receipt');
  perform set_config('request.jwt.claim.sub',customer::text,true);
  perform public.tour_set_reservation(booking,'cancelled','QA partial cancel');
  perform pg_temp.verify(exists(select 1 from jsonb_array_elements(public.tour_my_reservations()) r where r->>'id'=booking::text and r->>'refund_status'='pending' and (r->>'refund_amount')::bigint=partial),'cancelled partial payment refunds actual received amount');
  perform public.tour_set_refund_account(booking,'QA BANK','0123456789','DEMO QA');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  select r->>'refund_token' into token from jsonb_array_elements(public.admin_tour_refunds()) r where r->>'id'=booking::text;
  perform public.admin_complete_tour_refund_checked(booking,'QA PARTIAL REFUNDED',token);
  perform pg_temp.verify((select outcome='refunded-partial' from public.payment_transactions where id=tx+2),'refunded partial receipt no longer waits for reconciliation');
  perform pg_temp.verify((select refund_status='completed' and payment_status='refunded' and refund_amount=partial from public.tour_reservations where id=booking),'operator sees exact partial refund completed');
  perform pg_temp.verify((select count(*)=1 from public.notifications where ref=booking::text and user_id=customer and kind='tour.requested'),'customer receives booking request notification once');
  perform pg_temp.verify((select count(*)=1 from public.notifications where ref=booking::text and user_id=customer and kind='tour.refund_pending' and body like '%'||public.vnd(partial)||'%'),'partial refund notification names actual received amount');
  perform pg_temp.verify((select count(*)=1 from public.notifications where ref=booking::text and user_id=customer and kind='tour.refund_account'),'customer receives refund account saved notification');
  perform pg_temp.verify((select count(*)=1 from public.notifications where ref=booking::text and user_id=owner_id and kind='tour.refunded' and link like '%operator=%&tab=reservations&reservation='||booking),'operator refund notification links exact business and reservation');
  perform pg_temp.verify(not exists(select 1 from public.notifications where ref=booking::text and (body like '%0123456789%' or kind='tour.paid')),'partial refund notifications expose no bank account and never claim fully paid');

end $audit$;
select * from tour_sync_checks;
rollback;
