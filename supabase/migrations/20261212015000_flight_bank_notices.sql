begin;
set local lock_timeout='5s';
create function private.flight_bank_notice(k public.flight_demo_bookings,prior public.flight_demo_bookings) returns void
language plpgsql security definer set search_path='' as $$
declare stage text; title text; body text;
begin
  if k.payment_status='paid' and prior.payment_status<>'paid' then
    stage:='paid';title:='Đã nhận thanh toán thử vé máy bay Demo';body:='Đã ghi nhận '||public.vnd(k.bank_received)||' tiền chuyển khoản thật cho toàn bộ hành trình.';
  elsif k.refund_status='completed' and prior.refund_status<>'completed' then
    stage:='refunded';title:='Đã ghi nhận hoàn tiền vé máy bay Demo';body:='Đã ghi nhận hoàn '||public.vnd(k.refund_amount)||'. Mã giao dịch: '||coalesce(k.refund_reference,'')||'.';
  elsif k.refund_status='pending' and prior.refund_status<>'pending' then
    stage:='refund_pending';title:='Chờ hoàn tiền vé máy bay Demo';body:='Vé đã huỷ hoặc hết hạn. Mở vé để kiểm tra số tiền và tài khoản nhận hoàn. Tiền chưa được xác nhận hoàn tất.';
  elsif k.status='cancelled' and prior.status<>'cancelled' then
    stage:='cancelled';title:='Đã huỷ vé máy bay Demo';body:='Chưa có tiền được ghi nhận cho vé này. Ghế đã được mở lại.';
  elsif k.status='expired' and prior.status<>'expired' then
    stage:='expired';title:='Hết hạn giữ chỗ máy bay Demo';body:='Ghế đã được mở lại. Không chuyển khoản cho mã vé đã hết hạn.';
  elsif k.status='held' and jsonb_array_length(prior.legs)=0 and jsonb_array_length(k.legs)>0 then
    stage:='held';title:='Đã giữ chỗ vé máy bay Demo';body:='Giá minh hoạ '||public.vnd(k.total_price)||'. Thanh toán thử '||public.vnd(k.transfer_total)||' bằng QR trên vé trước hạn giữ chỗ. Đây là chuyển khoản thật, không phải vé hãng.';
  else return; end if;
  insert into public.notifications(user_id,kind,ref,title,body,link,email_status,email_error,created_at)
    values(k.user_id,'flight_demo.'||stage,k.id::text,title,'FTD-'||upper(left(k.id::text,8))||' · '||body,'/flights/ticket/'||k.id,
      case when private.flight_demo_email_allowed(k.user_id) then 'pending' else 'skipped' end,
      case when private.flight_demo_email_allowed(k.user_id) then null else 'demo-in-app-only' end,clock_timestamp())
    on conflict(user_id,kind,ref) where kind like 'flight_demo.%' do nothing;
end $$;
do $$ declare f text; begin
  f:=pg_get_functiondef('private.flight_demo_notify()'::regprocedure);
  execute replace(f,'begin',E'begin\n  if new.payment_mode=''bank_demo'' then perform private.flight_bank_notice(new,old); return null; end if;\n');
  f:=pg_get_functiondef('public.notification_email_flight_context(uuid,uuid)'::regprocedure);
  execute replace(f,'''total_price'',k.total_price','''total_price'',k.total_price,''payment_mode'',k.payment_mode,''transfer_total'',k.transfer_total,''refund_status'',k.refund_status');
  f:=pg_get_functiondef('private.notification_email_skip_reason(public.notifications)'::regprocedure);
  f:=replace(f,$k$'flight_demo.held','flight_demo.paid','flight_demo.cancelled','flight_demo.refunded','flight_demo.expired'$k$,$k$'flight_demo.held','flight_demo.paid','flight_demo.cancelled','flight_demo.refunded','flight_demo.expired','flight_demo.refund_pending'$k$);
  execute replace(f,'if n.kind not in',$k$if n.kind='flight_demo.refund_pending' and k.refund_status<>'pending' then return 'flight-state-superseded'; end if; if n.kind not in$k$);
end $$;
revoke all on function private.flight_bank_notice(public.flight_demo_bookings,public.flight_demo_bookings) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
