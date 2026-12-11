begin;
set local lock_timeout='5s';
create function private.flight_demo_email_allowed(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((select u.email_confirmed_at is not null and lower(coalesce(u.email,'')) ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    and lower(u.email) !~ '(@|[.])(test|invalid|localhost|local|example)$'
    and lower(u.email) !~ '@([^.@]+[.])*example[.](com|org|net)$'
    and not (coalesce(u.raw_user_meta_data,'{}'::jsonb) ? 'foodtrip_bus_demo') from auth.users u where u.id=p_user),false)
$$;
revoke all on function private.flight_demo_email_allowed(uuid) from public,anon,authenticated,service_role;
create or replace function private.flight_demo_notify() returns trigger
language plpgsql security definer set search_path='' as $$
declare event_kind text; event_title text; detail text; itinerary text; reference text; release_note text;
begin
  reference:='FTD-'||upper(left(new.id::text,8));
  itinerary:=coalesce(new.legs->0->>'origin','')||' → '||coalesce(new.legs->0->>'destination','')||
    case when jsonb_array_length(new.legs)=2 then ' · khứ hồi' else ' · một chiều' end;
  detail:=reference||' · '||itinerary||' · '||cardinality(new.passengers)||' hành khách. ';
  if new.legs->0->>'departs_at' is not null then
    detail:=detail||'Khởi hành '||to_char((new.legs->0->>'departs_at')::timestamptz at time zone 'Asia/Ho_Chi_Minh','HH24:MI DD/MM/YYYY')||' (giờ Việt Nam). ';
  end if;
  release_note:=case when jsonb_array_length(new.legs)=2 then 'Ghế cả hai lượt đã được trả lại.' else 'Ghế lượt đi đã được trả lại.' end;
  -- The automatic allocator writes the legs before the selected-seat wrapper
  -- replaces them. Hold notices therefore link to the ticket instead of
  -- copying transient seat assignments into the notification body.
  if new.status='held' and jsonb_array_length(old.legs)=0 and jsonb_array_length(new.legs)>0 then
    event_kind:='flight_demo.held';event_title:='Đã giữ chỗ vé máy bay Demo';
    detail:=detail||'Tổng '||public.vnd(new.total_price)||' Demo. Xác nhận thanh toán Demo trước '||to_char(new.hold_until at time zone 'Asia/Ho_Chi_Minh','HH24:MI DD/MM/YYYY')||' (giờ Việt Nam). Mở vé để xem ghế đã chọn.';
  elsif new.status='confirmed' and new.payment_status='paid' and old.payment_status is distinct from 'paid' then
    event_kind:='flight_demo.paid';event_title:='Đã xác nhận thanh toán vé máy bay Demo';
    detail:=detail||'Đã xác nhận '||public.vnd(new.total_price)||' Demo cho toàn bộ hành trình. Không có giao dịch ngân hàng.';
  elsif new.status='cancelled' and old.status is distinct from 'cancelled' then
    if new.payment_status='refunded' and new.refund_amount>0 then
      event_kind:='flight_demo.refunded';event_title:='Đã huỷ vé và hoàn tiền máy bay Demo';
      detail:=detail||'Đã hoàn '||public.vnd(new.refund_amount)||' Demo. '||release_note||' Không chuyển tiền thật.';
    else
      event_kind:='flight_demo.cancelled';event_title:='Đã huỷ vé máy bay Demo';
      detail:=detail||'Vé chưa thanh toán Demo, không phát sinh khoản hoàn. '||release_note;
    end if;
  elsif new.status='expired' and old.status is distinct from 'expired' then
    event_kind:='flight_demo.expired';event_title:='Hết hạn giữ chỗ máy bay Demo';
    detail:=detail||'Chưa xác nhận thanh toán trong thời gian giữ chỗ. '||release_note||' Bạn có thể tìm và chọn chuyến khác.';
  else return null;
  end if;
  insert into public.notifications(user_id,kind,ref,title,body,link,email_status,email_error,created_at)
    values(new.user_id,event_kind,new.id::text,event_title,left(detail,1000),'/flights/ticket/'||new.id,case when private.flight_demo_email_allowed(new.user_id) then 'pending' else 'skipped' end,case when private.flight_demo_email_allowed(new.user_id) then null else 'demo-in-app-only' end,clock_timestamp())
    on conflict(user_id,kind,ref) where kind like 'flight_demo.%' do nothing;
  return null;
end $$;
revoke all on function private.flight_demo_notify() from public,anon,authenticated,service_role;

create function private.notification_email_skip_before_flights(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare r public.tour_reservations; operator uuid;
begin
  if n.created_at<now()-interval '7 days' then return 'event-expired'; end if;
  if n.kind not like 'tour.%' then return null; end if;
  if coalesce(n.ref,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'invalid-tour-reference'; end if;
  select * into r from public.tour_reservations where id=n.ref::uuid;
  if r.id is null then return 'tour-unavailable'; end if;
  select t.operator_id into operator from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=r.departure_id;
  if n.user_id is distinct from r.user_id and not exists(select 1 from public.tour_members m where m.operator_id=operator and m.user_id=n.user_id and m.role in ('owner','manager')) then return 'recipient-access-removed'; end if;
  if (n.kind='tour.requested' and r.status<>'requested')
    or (n.kind='tour.confirmed' and (r.status<>'confirmed' or r.payment_status<>'unpaid'))
    or (n.kind in ('tour.refund_pending','tour.refund_account') and r.refund_status is distinct from 'pending') then return 'tour-state-superseded'; end if;
  return null;
end $$;
revoke all on function private.notification_email_skip_before_flights(public.notifications) from public,anon,authenticated,service_role;


create or replace function private.notification_email_skip_reason(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  if n.kind not like 'flight_demo.%' then return private.notification_email_skip_before_flights(n); end if;
  if n.created_at<clock_timestamp()-interval '7 days' then return 'event-expired'; end if;
  if coalesce(n.ref,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'invalid-flight-reference'; end if;
  select * into k from public.flight_demo_bookings where id=n.ref::uuid and user_id=n.user_id;
  if k.id is null then return 'flight-recipient-mismatch'; end if;
  if not private.flight_demo_email_allowed(n.user_id) then return 'recipient-unverified-or-test'; end if;
  if (n.kind='flight_demo.held' and (k.status<>'held' or k.hold_until<=clock_timestamp() or exists(select 1 from jsonb_array_elements(k.legs) l where (l->>'departs_at')::timestamptz<=clock_timestamp())))
    or (n.kind='flight_demo.paid' and k.payment_status not in ('paid','refunded'))
    or (n.kind='flight_demo.refunded' and (k.payment_status<>'refunded' or k.refund_amount<=0))
    or (n.kind='flight_demo.cancelled' and (k.status<>'cancelled' or k.refund_amount>0))
    or (n.kind='flight_demo.expired' and k.status<>'expired') then return 'flight-state-superseded'; end if;
  if n.kind not in ('flight_demo.held','flight_demo.paid','flight_demo.cancelled','flight_demo.refunded','flight_demo.expired') then return 'unsupported-flight-event'; end if;
  return null;
end $$;
revoke all on function private.notification_email_skip_reason(public.notifications) from public,anon,authenticated,service_role;

-- Read the final selected-seat snapshots, not the allocator's intermediate
-- state. No passenger names or phone numbers leave through this email context.
create function public.notification_email_flight_context(p_id uuid,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n public.notifications; k public.flight_demo_bookings; reason text;
begin
  select * into n from public.notifications where id=p_id for update;
  if n.id is null or n.email_status<>'pending' or n.email_claim_token is distinct from p_token or p_token is null then raise exception 'email-claim-lost'; end if;
  if n.kind not like 'flight_demo.%' then raise exception 'not-flight-notice'; end if;
  reason:=private.notification_email_skip_reason(n);
  if reason is not null then return jsonb_build_object('skipped',reason); end if;
  select * into strict k from public.flight_demo_bookings where id=n.ref::uuid and user_id=n.user_id;
  return jsonb_build_object('context',jsonb_build_object('reference','FTD-'||upper(left(k.id::text,8)),
    'passenger_count',cardinality(k.passengers),'status',k.status,'payment_status',k.payment_status,
    'total_price',k.total_price,'refund_amount',k.refund_amount,'hold_until',k.hold_until,
    'legs',(select jsonb_agg(jsonb_build_object('origin',leg->>'origin','destination',leg->>'destination',
      'departs_at',leg->>'departs_at','arrives_at',leg->>'arrives_at','number',leg->>'number','seats',leg->'seats') order by pos)
      from jsonb_array_elements(k.legs) with ordinality as x(leg,pos))));
end $$;
revoke all on function public.notification_email_flight_context(uuid,uuid) from public,anon,authenticated;
grant execute on function public.notification_email_flight_context(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
