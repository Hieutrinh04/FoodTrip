begin;
set local lock_timeout='5s';
create unique index notifications_flight_demo_event on public.notifications(user_id,kind,ref) where kind like 'flight_demo.%';

create function private.flight_demo_notify() returns trigger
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
    values(new.user_id,event_kind,new.id::text,event_title,left(detail,1000),'/flights/ticket/'||new.id,'skipped','demo-in-app-only',clock_timestamp())
    on conflict(user_id,kind,ref) where kind like 'flight_demo.%' do nothing;
  return null;
end $$;
revoke all on function private.flight_demo_notify() from public,anon,authenticated,service_role;
create trigger flight_demo_booking_notify after update on public.flight_demo_bookings for each row execute function private.flight_demo_notify();

create function public.flight_demo_notifications(p_ticket uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.flight_demo_bookings where id=p_ticket and user_id=auth.uid()) then raise exception 'not-your-ticket' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'title',n.title,'body',n.body,'created_at',n.created_at) order by n.created_at,case n.kind when 'flight_demo.held' then 0 when 'flight_demo.paid' then 1 else 2 end,n.id)
    from public.notifications n where n.user_id=auth.uid() and n.ref=p_ticket::text and n.kind like 'flight_demo.%'),'[]'::jsonb);
end $$;
revoke all on function public.flight_demo_notifications(uuid) from public,anon;
grant execute on function public.flight_demo_notifications(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
