begin;
set local lock_timeout='5s';

-- Only server-classified virtual tickets can be settled without bank funds.
-- The caller already locked the order and checked every seat and deadline.
create or replace function private.confirm_virtual_trip_ticket(i public.trip_order_items)
returns void language plpgsql security definer set search_path='' as $$
declare guest uuid;
begin
 if i.transfer_total<>0 then raise exception 'bank-required'; end if;
 select user_id into strict guest from public.trip_orders where id=i.order_id and state='pending';
 if i.kind='bus' then
  update public.bus_tickets set status='confirmed',payment_status='paid',payment_txn_ref='SIMULATED',paid_at=clock_timestamp(),hold_until=null
   where id=i.ref_id and user_id=guest and is_simulated and status='held' and payment_status='unpaid' and hold_until>clock_timestamp();
  if not found then raise exception 'service-unavailable'; end if;
  perform public.notify(guest,'bus.simulated','Đã xác nhận vé xe mô phỏng',
    'Ghế '||array_to_string(array(select jsonb_array_elements_text(i.args->'seats')),', ')||'. Không thu tiền thật, không có xe đón khách.',
    '/checkout/order/'||i.order_id,i.ref_id::text);
 elsif i.kind='flight' then
  update public.flight_demo_bookings set status='confirmed',payment_status='paid',paid_at=clock_timestamp(),hold_until=null
   where id=i.ref_id and user_id=guest and payment_mode='virtual' and status='held' and payment_status='unpaid' and hold_until>clock_timestamp();
  if not found then raise exception 'service-unavailable'; end if;
 else raise exception 'bank-required';
 end if;
end $$;
revoke all on function private.confirm_virtual_trip_ticket(public.trip_order_items) from public,anon,authenticated,service_role;

do $patch$
declare f text; marker text;
begin
 f:=pg_get_functiondef('private.trip_order_payable(uuid)'::regprocedure);
 if strpos(f,'k.is_simulated and i.transfer_total=0')=0 then
  f:=replace(f,'and not k.is_simulated', $b$and k.is_simulated=o.is_simulated and ((k.is_simulated and i.transfer_total=0)
    or (not k.is_simulated and i.transfer_total=coalesce(k.transfer_total,k.total_price) and i.transfer_total>0))$b$);
  f:=replace(f,$m$and k.payment_mode='bank_demo'$m$,$b$and ((k.payment_mode='bank_demo' and i.transfer_total=k.transfer_total and i.transfer_total>0)
    or (k.payment_mode='virtual' and i.transfer_total=0))$b$);
  if strpos(f,'k.is_simulated and i.transfer_total=0')=0 or strpos(f,'virtual')=0 then raise exception 'unexpected-payable'; end if;
  execute f;
 end if;

 f:=pg_get_functiondef('public.trip_order_prepare(uuid)'::regprocedure);
 if strpos(f,'confirm_virtual_trip_ticket')=0 then
  f:=replace(f,'select total_price,coalesce(transfer_total,total_price),least(deadline,hold_until)',
   'select total_price,case when is_simulated then 0 else coalesce(transfer_total,total_price) end,least(deadline,hold_until)');
  f:=replace(f,'where id=rid and not is_simulated;', 'where id=rid;');
  f:=replace(f,$m$select total_price,transfer_total,least(deadline,hold_until) into amount,transfer,deadline from public.flight_demo_bookings where id=rid and payment_mode='bank_demo';$m$,
   $b$select total_price,case when payment_mode='virtual' then 0 else transfer_total end,least(deadline,hold_until) into amount,transfer,deadline from public.flight_demo_bookings where id=rid;$b$);
  marker:='hold_until=deadline where id=o.id;';
  if strpos(f,marker)=0 or strpos(f,'when is_simulated then 0')=0 or strpos(f,'virtual')=0 or strpos(f,'and not is_simulated')>0 then raise exception 'unexpected-prepare'; end if;
  execute replace(f,marker,marker||$b$
 if exists(select from public.trip_orders where id=o.id and transfer_total=0) then
  for i in select * from public.trip_order_items where order_id=o.id order by kind,ref_id loop
   perform private.confirm_virtual_trip_ticket(i);
  end loop;
  update public.trip_orders set state='paid',paid_at=clock_timestamp(),hold_until=null where id=o.id;
  perform public.notify(o.user_id,'trip.confirmed','Đã xác nhận vé mô phỏng','Không thu tiền thật. Vé không dùng để đi lại.','/checkout/order/'||o.id,o.id::text);
 end if;$b$);
 end if;

 -- Mixed orders: wait for the full paid portion. Never create a SePay
 -- allocation or count virtual fares as revenue.
 f:=pg_get_functiondef('public.apply_sepay_transfer(jsonb,text,boolean)'::regprocedure);
 marker:='ledger_id:=-nextval(';
 if strpos(f,'confirm_virtual_trip_ticket')=0 then
  if strpos(f,marker)=0 then raise exception 'unexpected-allocation'; end if;
  execute replace(f,marker,'if i.transfer_total=0 then perform private.confirm_virtual_trip_ticket(i); continue; end if; '||marker);
 end if;

 -- Do not count simulated refunds as cash returned by the bank.
 f:=pg_get_functiondef('private.trip_order_json(uuid)'::regprocedure);
 if strpos(f,'k.is_simulated then 0')=0 then
  f:=replace(f,$m$'refund_amount',k.refund_amount,'starts_at'$m$,$b$'refund_amount',case when k.is_simulated then 0 else k.refund_amount end,'starts_at'$b$);
  f:=replace(f,$m$'refund_amount',k.refund_amount,'details'$m$,$b$'refund_amount',case when k.payment_mode='virtual' then 0 else k.refund_amount end,'details'$b$);
  if strpos(f,'k.is_simulated then 0')=0 or strpos(f,'virtual')=0 then raise exception 'unexpected-summary'; end if;
  execute f;
 end if;

 -- A child ticket in a mixed order must not be confirmed separately.
 foreach marker in array array['public.bus_confirm_simulated_payment(uuid)','public.flight_demo_confirm(uuid)'] loop
  f:=pg_get_functiondef(marker::regprocedure);
  if strpos(f,'trip-order-pending')=0 then
   execute regexp_replace(f,'\mbegin\M',format($b$begin
    if exists(select from public.trip_order_items it join public.trip_orders tr on tr.id=it.order_id
      where it.kind=%L and it.ref_id=p_ticket and tr.user_id=auth.uid() and tr.state='pending')
      then raise exception 'trip-order-pending'; end if;$b$,case when marker like '%bus%' then 'bus' else 'flight' end));
  end if;
 end loop;
end $patch$;
commit;
