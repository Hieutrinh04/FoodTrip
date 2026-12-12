begin;
set local lock_timeout='5s';
create unique index bus_customer_lifecycle_notice_once on public.notifications(user_id,kind,ref)
  where kind in ('bus.seats_held','bus.ticket_cancelled','bus.ticket_expired','bus.order_cancelled','bus.order_expired','bus.order_changed');
-- Read final transaction state: round-trip children are linked after insertion,
-- and both legs are cancelled sequentially within one atomic transaction.
create function private.bus_customer_lifecycle_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare k public.bus_tickets; g public.bus_roundtrip_orders; event text; title text; detail text;
  reference text; target text; amount bigint; pending boolean; simulated boolean; terminal boolean;
begin
  if tg_op='UPDATE' then
    if new.status is not distinct from old.status then return null; end if;
  end if;
  select * into k from public.bus_tickets where id=new.id;
  if k.id is null then return null; end if;
  reference:=k.id::text; target:='/bus/ticket/'||k.id;
  amount:=k.refund_amount; pending:=k.payment_status='refund_pending'; simulated:=k.is_simulated;
  if k.roundtrip_id is not null then
    select * into g from public.bus_roundtrip_orders where id=k.roundtrip_id;
    reference:=g.id::text;target:='/bus/roundtrip/ticket/'||g.id;
    select bool_and(status in ('cancelled','expired')),coalesce(sum(refund_amount),0),bool_or(payment_status='refund_pending'),bool_and(is_simulated)
      into terminal,amount,pending,simulated from public.bus_tickets where roundtrip_id=g.id;
    if terminal then
      event:=case when exists(select 1 from public.bus_tickets where roundtrip_id=g.id and status='cancelled') then 'bus.order_cancelled' else 'bus.order_expired' end;
    elsif exists(select 1 from public.bus_tickets where roundtrip_id=g.id and status in ('cancelled','expired')) then event:='bus.order_changed';
    elsif tg_op='INSERT' and not exists(select 1 from public.bus_tickets where roundtrip_id=g.id and status<>'held') then event:='bus.seats_held';
    else return null;
    end if;
    detail:='Đơn khứ hồi '||g.payment_code||'. ';
  else
    event:=case when k.status='cancelled' then 'bus.ticket_cancelled' when k.status='expired' then 'bus.ticket_expired'
      when tg_op='INSERT' and k.status='held' then 'bus.seats_held' end;
    detail:='Vé '||k.payment_code||'. ';
  end if;
  if event is null then return null; end if;
  title:=case when event='bus.seats_held' then 'Đã giữ ghế vé xe'
    when event in ('bus.ticket_expired','bus.order_expired') then 'Hết hạn giữ ghế vé xe'
    when event='bus.order_changed' then 'Một lượt vé xe khứ hồi đã thay đổi'
    else 'Đã huỷ vé xe' end;
  if simulated then title:=title||' giả lập'; end if;
  detail:=detail||case when event='bus.seats_held' then 'Mở vé để xem ghế, thời hạn giữ chỗ và bước thanh toán.'
    when event in ('bus.ticket_expired','bus.order_expired') then 'Ghế giữ chỗ đã được mở lại. Mở vé để kiểm tra trạng thái mới nhất trước khi thanh toán.'
    else case when pending and amount>0 then 'Đang chờ hoàn '||public.vnd(amount)||'. Đây chưa phải xác nhận đã chuyển tiền hoàn.'
      when simulated and amount>0 then 'Đã hoàn '||public.vnd(amount)||' giả lập. Không có chuyển tiền thật.'
      else 'Mở vé để kiểm tra trạng thái từng lượt và khoản hoàn, nếu có.' end end;
  insert into public.notifications(user_id,kind,ref,title,body,link,email_status,email_error,created_at)
    values(k.user_id,event,reference,title,detail,target,case when simulated then 'skipped' else 'pending' end,
      case when simulated then 'demo-in-app-only' end,clock_timestamp())
    on conflict(user_id,kind,ref) where kind in ('bus.seats_held','bus.ticket_cancelled','bus.ticket_expired','bus.order_cancelled','bus.order_expired','bus.order_changed') do nothing;
  return null;
end $$;
revoke all on function private.bus_customer_lifecycle_notice() from public,anon,authenticated,service_role;
create constraint trigger bus_customer_lifecycle_notice after insert or update on public.bus_tickets
  deferrable initially deferred for each row execute function private.bus_customer_lifecycle_notice();
create function private.notification_email_bus_lifecycle_skip(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare own boolean; held boolean; pending boolean; simulated boolean;
begin
  if n.created_at<clock_timestamp()-interval '7 days' then return 'event-expired'; end if;
  if coalesce(n.ref,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'invalid-bus-reference'; end if;
  select bool_and(user_id=n.user_id),bool_and(status='held' and hold_until>clock_timestamp() and (snapshot->>'departs_at')::timestamptz>clock_timestamp()),
    bool_or(payment_status='refund_pending'),bool_or(is_simulated)
    into own,held,pending,simulated from public.bus_tickets where id=n.ref::uuid or roundtrip_id=n.ref::uuid;
  if own is distinct from true then return 'bus-recipient-mismatch'; end if;
  if simulated then return 'demo-in-app-only'; end if;
  if n.kind='bus.seats_held' and held is distinct from true then return 'bus-state-superseded'; end if;
  if n.body like '%Đang chờ hoàn %' and pending is distinct from true then return 'bus-state-superseded'; end if;
  return null;
end $$;
revoke all on function private.notification_email_bus_lifecycle_skip(public.notifications) from public,anon,authenticated,service_role;
create or replace function private.notification_email_skip_reason(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare k public.flight_demo_bookings;
begin
  if n.kind in ('bus.seats_held','bus.ticket_cancelled','bus.ticket_expired','bus.order_cancelled','bus.order_expired','bus.order_changed') then return private.notification_email_bus_lifecycle_skip(n); end if;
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

notify pgrst,'reload schema';
commit;
