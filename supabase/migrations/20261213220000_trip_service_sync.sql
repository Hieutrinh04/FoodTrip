begin;
set local lock_timeout='5s';

-- A released unpaid room keeps fulfillment_status='awaiting' in the inventory
-- table. Use the payment cancellation in the order and its aggregate as well.
do $patch$
declare f text:=pg_get_functiondef('private.trip_order_json(uuid)'::regprocedure);
 marker text:=$m$'status',b.fulfillment_status,'payment_status'$m$;
begin
 if strpos(f,'released room')=0 then
  if strpos(f,marker)=0 then raise exception 'unexpected-trip-json'; end if;
  execute replace(f,marker,$r$'status',case /* released room */ when b.payment_status='cancelled' and b.fulfillment_status='awaiting' then 'cancelled' else b.fulfillment_status end,'payment_status'$r$);
 end if;
end $patch$;

-- Owner-only links. Public itinerary viewers never receive booking details.
-- Only paid orders are linked to saved plans. Reuse the canonical service
-- states, without exporting the contact, bank details or passenger data.
create or replace function public.my_trip_links(p_plan uuid default null,p_ref uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'login-required'; end if;
 if p_plan is null then
  select coalesce(jsonb_agg(jsonb_build_object('order_id',o.id,'state',o.state,'kind',i.kind,'ref_id',i.ref_id,
    'transfer_total',i.transfer_total)), '[]') into result
   from public.trip_orders o join public.trip_order_items i on i.order_id=o.id
   where o.user_id=uid and i.ref_id is not null and
    ((p_ref is not null and i.ref_id=p_ref) or (p_ref is null and i.kind in ('tour','hotel')));
 else
  with orders as materialized (
   select o.id,o.paid_at,private.trip_order_json(o.id) as j from public.trip_orders o
    join public.itineraries p on p.id=o.saved_itinerary_id and p.user_id=uid
    where o.user_id=uid and o.state='paid' and p.id=p_plan order by o.id
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'state','paid','payment_code',j->'payment_code',
    'transfer_total',j->'transfer_total','summary',j->'summary','items',(
     select jsonb_agg(jsonb_build_object('kind',it->'kind','title',it->'title',
      'total',it->'total_price','transfer_total',it->'transfer_total',
      'summary',left(j->'source'->((it->>'position')::int)->>'summary',1000),
      'status',it#>>'{service,status}','payment_status',it#>>'{service,payment_status}',
      'refund_status',it#>>'{service,refund_status}','refund_amount',it#>'{service,refund_amount}') order by (it->>'position')::int)
     from jsonb_array_elements(j->'items') it)) order by paid_at desc),'[]') into result from orders;
 end if;
 return result;
end $$;
revoke all on function public.my_trip_links(uuid,uuid) from public,anon,service_role;
grant execute on function public.my_trip_links(uuid,uuid) to authenticated;

-- Notify once per balance change. Pending transfers have not been allocated
-- yet, so only announce a refund once the hold ends or settlement completes.
create or replace function private.trip_balance_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare due bigint:=new.received_amount-new.allocated_amount-new.refunded_amount;
 prior bigint:=old.received_amount-old.allocated_amount-old.refunded_amount;
 target text:='/checkout/order/'||new.id;
begin
 if new.refunded_amount>old.refunded_amount then
  perform public.notify(new.user_id,'trip.refunded','Đã ghi nhận hoàn tiền đơn chung',
   new.payment_code||' · Đã ghi nhận hoàn '||public.vnd(new.refunded_amount-old.refunded_amount)||' cho khoản chưa phân bổ.',target,new.id::text);
 elsif new.state<>'pending' and due>0 and (old.state='pending' or due>prior) then
  perform public.notify(new.user_id,'trip.refund_pending','Đơn chung có khoản chờ hoàn',
   new.payment_code||' · '||public.vnd(due)||'. Mở đơn để kiểm tra tài khoản nhận hoàn.',target,new.id::text);
 elsif new.state is distinct from old.state and new.state in ('expired','cancelled','needs_changes') then
  perform public.notify(new.user_id,'trip.'||new.state,case new.state when 'expired' then 'Đơn chung hết hạn giữ chỗ'
    when 'cancelled' then 'Đã huỷ đơn chung' else 'Cần chọn lại dịch vụ' end,
    new.payment_code||' · Không chuyển tiền theo mã QR cũ. Mở đơn để xem chi tiết.',target,new.id::text);
 end if;
 return null;
end $$;
revoke all on function private.trip_balance_notice() from public,anon,authenticated,service_role;
drop trigger if exists trip_balance_notice on public.trip_orders;
create trigger trip_balance_notice after update of state,received_amount,refunded_amount on public.trip_orders
 for each row execute function private.trip_balance_notice();

-- Lock and verify the balance in the same statement as the account update.
create or replace function public.trip_order_refund_account(p_order uuid,p_bank text,p_account text,p_holder text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if length(btrim(coalesce(p_bank,'')))<2 or coalesce(p_account,'')!~'^[0-9]{6,20}$' or length(btrim(coalesce(p_holder,'')))<2 then raise exception 'invalid-refund-account'; end if;
 update public.trip_orders set refund_bank=left(btrim(p_bank),100),refund_account=p_account,refund_holder=left(btrim(p_holder),150)
  where id=p_order and user_id=auth.uid() and received_amount>allocated_amount+refunded_amount and state<>'pending';
 if not found then raise exception 'no-pending-refund'; end if;
 return public.trip_order_get(p_order);
end $$;
create or replace function private.notification_email_skip_reason(n public.notifications)
returns text language plpgsql stable security definer set search_path='' as $$
begin
 if n.kind='trip.refund_pending' and not exists(
  select from public.trip_orders t where t.id::text=n.ref and t.user_id=n.user_id
   and t.state<>'pending' and t.received_amount>t.allocated_amount+t.refunded_amount
 ) then return 'trip-state-superseded'; end if;
 if n.kind in ('trip.needs_changes','trip.cancelled','trip.expired') and not exists(
  select from public.trip_orders t where t.id::text=n.ref and t.user_id=n.user_id and 'trip.'||t.state=n.kind
 ) then return 'trip-state-superseded'; end if;
 if n.kind='trip.paid' then
  if exists(select from public.trip_orders t where t.id::text=n.ref and t.user_id=n.user_id
   and t.state='paid' and t.paid_at is not null and t.allocated_amount=t.transfer_total and t.allocated_amount>0)
   then return null; end if;
  return 'receipt-unavailable';
 end if;
 if n.kind='trip.order' and not exists(select from public.trip_orders t where t.id::text=n.ref
    and t.user_id=n.user_id and t.state in ('pending','awaiting_confirmation')) then return 'trip-state-superseded'; end if;
 return private.email_skip_before_trip_receipts(n);
end $$;
revoke all on function private.notification_email_skip_reason(public.notifications) from public,anon,authenticated,service_role;

notify pgrst,'reload schema';
commit;
