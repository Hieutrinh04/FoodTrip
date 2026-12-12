begin;
set local lock_timeout='5s';
-- Notifications are written in the same transaction as the booking transition.
create or replace function public.tour_reservations_notify() returns trigger
language plpgsql security definer set search_path='' as $$
declare title text; operator uuid; starts timestamptz; detail text; guest_link text; partner_link text;
begin
  select coalesce(new.tour_snapshot->>'title',t.title),t.operator_id,d.starts_at into title,operator,starts
    from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=new.departure_id;
  guest_link:='/bookings?tourReservation='||new.id||'#tours';
  partner_link:='/partner/tours?operator='||operator||'&tab=reservations&reservation='||new.id;
  detail:=title||' · '||to_char(starts at time zone 'Asia/Ho_Chi_Minh','HH24:MI DD/MM/YYYY')||' · '||new.seats||' người · Mã '||new.payment_code||'. ';
  if tg_op='INSERT' then
    perform public.notify(new.user_id,'tour.requested','Đã gửi yêu cầu đặt tour',detail||'Chờ nhà tour xác nhận chỗ. Bạn chưa cần thanh toán.',guest_link,new.id::text);
    perform public.notify_operator(operator,'tour.requested','Yêu cầu giữ chỗ mới',new.guest_name||' · '||detail||'Mở đơn để xác nhận hoặc từ chối.',partner_link,new.id::text);
  elsif new.status is distinct from old.status then
    if new.status='confirmed' then
      perform public.notify(new.user_id,'tour.confirmed','Nhà tour đã xác nhận chỗ',detail||case when coalesce(private.tour_payment_allowed(new.id),false)
        then 'Mở đơn để thanh toán '||public.vnd(new.total_price)||' bằng QR.' else 'Thanh toán '||public.vnd(new.total_price)||' trực tiếp theo hướng dẫn của nhà tour.' end,guest_link,new.id::text);
    elsif new.status='cancelled' then
      perform public.notify(new.user_id,'tour.cancelled','Đơn tour đã huỷ',detail||'Chỗ đã được trả lại.'||case when nullif(new.note,'') is not null then ' Lý do: '||left(new.note,300) else '' end,guest_link,new.id::text);
      perform public.notify_operator(operator,'tour.cancelled_by_guest',case when auth.uid()=new.user_id then 'Khách đã huỷ tour' else 'Đơn tour đã huỷ' end,new.guest_name||' · '||detail||'Chỗ đã được trả lại. Mở đơn để theo dõi thanh toán và hoàn tiền.',partner_link,new.id::text);
    elsif new.status='completed' then
      perform public.notify(new.user_id,'tour.completed','Tour đã hoàn thành',detail||'Cảm ơn bạn đã tham gia. Bạn có thể đánh giá trải nghiệm trong đơn.',guest_link,new.id::text);
    end if;
  end if;
  return null;
end $$;

create or replace function public.tour_payment_notify() returns trigger
language plpgsql security definer set search_path='' as $$
declare title text; operator uuid; detail text; guest_link text; partner_link text;
begin
  select coalesce(new.tour_snapshot->>'title',t.title),t.operator_id into title,operator
    from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=new.departure_id;
  detail:=title||' · Mã '||new.payment_code||' · ';
  guest_link:='/bookings?tourReservation='||new.id||'#tours';
  partner_link:='/partner/tours?operator='||operator||'&tab=reservations&reservation='||new.id;
  if new.payment_status='paid' and old.payment_status is distinct from 'paid' then
    perform public.notify(new.user_id,'tour.paid','Đã nhận thanh toán tour',detail||public.vnd(new.total_price)||'. Nhà tour đã được thông báo; bạn không cần chuyển lại.',guest_link,new.id::text);
    perform public.notify_operator(operator,'tour.paid','Khách đã thanh toán tour',new.guest_name||' · '||detail||public.vnd(new.total_price)||'.',partner_link,new.id::text);
  end if;
  if new.refund_status='pending' and old.refund_status is distinct from 'pending' then
    perform public.notify(new.user_id,'tour.refund_pending','Khoản hoàn tour đang chờ xử lý',detail||public.vnd(new.refund_amount)||'. '||case when nullif(new.refund_account,'') is null then 'Mở đơn và nhập tài khoản nhận hoàn để tiếp tục.' else 'Đã có tài khoản nhận hoàn. FoodTrip sẽ cập nhật khi hoàn tất.' end,guest_link,new.id::text);
    perform public.notify_operator(operator,'tour.refund_pending','Đơn tour đang chờ hoàn tiền',new.guest_name||' · '||detail||public.vnd(new.refund_amount)||'. FoodTrip xử lý khoản hoàn; mở đơn để theo dõi.',partner_link,new.id::text);
  end if;
  if new.refund_status='pending' and old.refund_status='pending'
    and (new.refund_bank,new.refund_account,new.refund_holder) is distinct from (old.refund_bank,old.refund_account,old.refund_holder) then
    perform public.notify(new.user_id,'tour.refund_account','Đã cập nhật tài khoản nhận hoàn',detail||public.vnd(new.refund_amount)||'. Thông tin mới đã được lưu. Khoản hoàn đang chờ FoodTrip xử lý.',guest_link,new.id::text);
  end if;
  if new.refund_status='completed' and old.refund_status is distinct from 'completed' then
    perform public.notify(new.user_id,'tour.refunded','Đã hoàn tiền tour',detail||public.vnd(new.refund_amount)||' · Mã giao dịch hoàn: '||coalesce(new.refund_reference,'')||'.',guest_link,new.id::text);
    perform public.notify_operator(operator,'tour.refunded','Đã hoàn tiền tour cho khách',new.guest_name||' · '||detail||public.vnd(new.refund_amount)||'. Khoản hoàn đã hoàn tất.',partner_link,new.id::text);
  end if;
  return null;
end $$;
revoke all on function public.tour_reservations_notify(),public.tour_payment_notify() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
