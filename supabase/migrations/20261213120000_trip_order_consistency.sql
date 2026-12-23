begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
create or replace function private.trip_order_json(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; result jsonb;
begin
 select * into o from public.trip_orders where id=p_order for update;
 if o.state='pending' and not private.trip_order_payable(o.id) then perform private.trip_order_release(o.id);update public.trip_orders set state='expired' where id=o.id returning * into o; end if;
 if o.state='needs_changes' or (o.state='awaiting_confirmation' and exists(select 1 from public.trip_order_items i join public.tour_reservations r on r.id=i.ref_id where i.order_id=o.id and i.kind='tour' and r.status not in('requested','confirmed'))) then
  perform private.trip_order_release(o.id);
  if o.state<>'needs_changes' then update public.trip_orders set state='needs_changes' where id=o.id returning * into o; end if;
 end if;
 select jsonb_agg(to_jsonb(i)||jsonb_build_object('service',case i.kind
  when 'hotel' then (select jsonb_build_object('status',b.fulfillment_status,'payment_status',b.payment_status,'refund_status',b.refund_status,'refund_amount',b.refund_amount,'starts_at',b.check_in,'ends_at',b.check_out,'name',b.hotel_name,'details',b.room_name) from public.bookings b where b.id=i.ref_id)
  when 'tour' then (select jsonb_build_object('status',r.status,'payment_status',r.payment_status,'refund_status',r.refund_status,'refund_amount',r.refund_amount,'starts_at',d.starts_at,'ends_at',d.ends_at,'name',t.title) from public.tour_reservations r join public.tour_departures d on d.id=r.departure_id join public.tours t on t.id=d.tour_id where r.id=i.ref_id)
  when 'bus' then (select jsonb_build_object('status',k.status,'payment_status',k.payment_status,'refund_status',case k.payment_status when 'refund_pending' then 'pending' when 'refunded' then 'completed' else 'none' end,'refund_amount',k.refund_amount,'starts_at',k.snapshot->>'departs_at','ends_at',k.snapshot->>'arrives_at','details',to_jsonb(k.seats)) from public.bus_tickets k where k.id=i.ref_id)
  when 'flight' then (select jsonb_build_object('status',k.status,'payment_status',k.payment_status,'refund_status',k.refund_status,'refund_amount',k.refund_amount,'details',k.legs) from public.flight_demo_bookings k where k.id=i.ref_id)
 end) order by i.position) into result from public.trip_order_items i where i.order_id=o.id;
 return to_jsonb(o)||jsonb_build_object('items',coalesce(result,'[]'::jsonb),'refund_due',o.received_amount-o.allocated_amount-o.refunded_amount,
 'state_token',md5(jsonb_build_array(o.id,o.state,o.received_amount,o.allocated_amount,o.refunded_amount,o.hold_until,result)::text),
 'summary',(select jsonb_build_object('services',count(*),
  'cancelled_services',count(*) filter(where x->'service'->>'status' in('cancelled','expired','rejected','guest_cancelled')),
  'refund_pending',coalesce(sum((x->'service'->>'refund_amount')::bigint) filter(where x->'service'->>'refund_status'='pending'),0)+case when o.state='pending' then 0 else o.received_amount-o.allocated_amount-o.refunded_amount end,
  'refunded',coalesce(sum((x->'service'->>'refund_amount')::bigint) filter(where x->'service'->>'refund_status'='completed' or x->'service'->>'payment_status'='refunded'),0)+o.refunded_amount)
  from jsonb_array_elements(coalesce(result,'[]')) x),
 'server_now',clock_timestamp());
end $$;

create or replace function public.admin_trip_order_refund(p_order uuid,p_amount bigint,p_token text,p_reference text) returns void language plpgsql security definer set search_path='' as $$
declare o public.trip_orders;
begin
 if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
 select * into o from public.trip_orders where id=p_order for update;
 if exists(select 1 from jsonb_array_elements(o.refund_log) e where e->>'request_token'=p_token and (e->>'amount')::bigint=p_amount and e->>'reference'=left(btrim(p_reference),200)) then return; end if;
 if o.id is null or p_token is distinct from md5(jsonb_build_array(o.id,o.received_amount,o.allocated_amount,o.refunded_amount,o.refund_bank,o.refund_account,o.refund_holder)::text)
  or o.state='pending' or p_amount<=0 or p_amount is distinct from o.received_amount-o.allocated_amount-o.refunded_amount or o.refund_account is null or length(btrim(coalesce(p_reference,'')))<3 then raise exception 'refund-changed'; end if;
 update public.trip_orders set refunded_amount=refunded_amount+p_amount,refund_log=refund_log||jsonb_build_array(jsonb_build_object('request_token',p_token,'amount',p_amount,'reference',left(btrim(p_reference),200),'at',clock_timestamp())) where id=o.id;
end $$;

-- A stale confirmation screen must not cancel after another tab received money.
create function public.trip_order_cancel_checked(p_order uuid,p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; j jsonb;
begin
 select * into o from public.trip_orders where id=p_order for update;
 if o.id is null or o.user_id is distinct from auth.uid() then raise exception 'not-your-order' using errcode='42501'; end if;
 if o.state='cancelled' then return private.trip_order_json(o.id); end if;
 perform private.trip_order_locks(o.id);
 j:=private.trip_order_json(o.id);
 if p_token is distinct from j->>'state_token' then raise exception 'trip-order-changed' using errcode='22023'; end if;
 return public.trip_order_cancel(o.id);
end $$;
revoke all on function public.trip_order_cancel_checked(uuid,text) from public,anon;
grant execute on function public.trip_order_cancel_checked(uuid,text) to authenticated;

-- The standalone bus webhook sends these explicitly; aggregate settlement
-- updates ticket rows atomically, so notify only that path on its transition.
create function private.trip_bus_paid_notify() returns trigger language plpgsql security definer set search_path='' as $$
declare order_id uuid;
begin
 if new.payment_status='paid' and old.payment_status is distinct from 'paid' and new.payment_txn_ref like 'TRIP-%' then
  select i.order_id into order_id from public.trip_order_items i where i.kind='bus' and i.ref_id=new.id;
  if order_id is not null then
   perform public.notify(new.user_id,'bus.confirmed','Đã thanh toán vé '||array_to_string(new.seats,', '),
    (new.snapshot->'route'->>'from_name')||' → '||(new.snapshot->'route'->>'to_name')||'. Đã thanh toán trong đơn chuyến đi; không cần chuyển lại.',
    '/checkout/order/'||order_id,new.id::text);
   perform private.bus_notify_operator((new.snapshot->'operator'->>'id')::uuid,'bus.ticket','Vé mới: '||array_to_string(new.seats,', '),
    new.passenger_name||' · Đã thanh toán qua đơn chuyến đi FoodTrip.',new.id::text);
  end if;
 end if;
 return null;
end $$;
revoke all on function private.trip_bus_paid_notify() from public,anon,authenticated,service_role;
create trigger trip_bus_paid_notify after update of payment_status on public.bus_tickets for each row execute function private.trip_bus_paid_notify();


create or replace function public.refresh_trip_orders() returns int language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; n int:=0;
begin
 for o in select * from public.trip_orders tr where (tr.state='pending' and tr.hold_until<=clock_timestamp()) or (tr.state in('awaiting_confirmation','needs_changes') and exists(select 1 from public.trip_order_items it join public.tour_reservations r on r.id=it.ref_id where it.order_id=tr.id and it.kind='tour' and ((tr.state='awaiting_confirmation' and r.status not in('requested','confirmed')) or (tr.state='needs_changes' and r.status in('requested','confirmed'))))) order by tr.created_at limit 500 for update of tr skip locked loop
  perform private.trip_order_json(o.id);n:=n+1;
 end loop;
 return n;
end $$;

notify pgrst,'reload schema';
commit;
