-- One trip order, one bank receipt stream, atomic allocation to existing services.
begin;
set local lock_timeout='5s';
set local statement_timeout='120s';
-- Enable only after the QR endpoints have been deployed with group guards.
insert into private.settings(key,value) values('trip_orders_enabled','false') on conflict(key) do nothing;
create table public.trip_orders(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),request_key uuid not null,
 fingerprint text not null,source jsonb not null,contact jsonb not null,
 state text not null default 'awaiting_confirmation' check(state in('awaiting_confirmation','pending','paid','cancelled','expired','needs_changes')),
 total_price bigint not null default 0,transfer_total bigint not null default 0,
 payment_code text not null unique default private.new_payment_code(),received_amount bigint not null default 0,
 allocated_amount bigint not null default 0,refunded_amount bigint not null default 0,
 refund_bank text,refund_account text,refund_holder text,refund_started_at timestamptz,refund_log jsonb not null default '[]',
 hold_until timestamptz,paid_at timestamptz,created_at timestamptz not null default clock_timestamp(),
 unique(user_id,request_key),check(received_amount>=0 and allocated_amount>=0 and refunded_amount>=0),
 check(allocated_amount+refunded_amount<=received_amount)
);
create table public.trip_order_items(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references public.trip_orders(id),position int not null,
 kind text not null check(kind in('hotel','tour','bus','flight')),args jsonb not null,ref_id uuid,
 title text not null default '',total_price bigint not null default 0,transfer_total bigint not null default 0,
 unique(order_id,position),unique(kind,ref_id)
);
create table public.trip_order_receipts(
 id bigint primary key,order_id uuid not null references public.trip_orders(id),amount bigint not null check(amount>=0),
 outcome text not null,raw jsonb not null,created_at timestamptz not null default clock_timestamp()
);
create index trip_orders_deadline on public.trip_orders(state,hold_until);
create index trip_orders_user on public.trip_orders(user_id,created_at desc);
create index trip_order_receipts_order on public.trip_order_receipts(order_id);
create sequence private.trip_allocation_id start 1000000000000;
alter table public.payment_transactions add column trip_order_item_id uuid unique references public.trip_order_items(id);
-- Child ledger rows use negative internal IDs. The bank IDs remain intact in
-- trip_order_receipts and in each allocation's raw.aggregate_transaction_ids.
-- Thus sum(payment_transactions.amount) never double-counts the bank receipt.

alter table public.trip_orders enable row level security;
alter table public.trip_order_items enable row level security;
alter table public.trip_order_receipts enable row level security;
revoke all on public.trip_orders,public.trip_order_items,public.trip_order_receipts from public,anon,authenticated;
grant select on public.trip_orders,public.trip_order_items,public.trip_order_receipts to service_role;

create function private.trip_order_locks(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
declare i public.trip_order_items;
begin
 for i in select * from public.trip_order_items where order_id=p_order and ref_id is not null order by kind,ref_id loop
  case i.kind
   when 'hotel' then perform id from public.bookings where id=i.ref_id for update;
   when 'tour' then perform id from public.tour_reservations where id=i.ref_id for update;
   when 'bus' then perform id from public.bus_tickets where id=i.ref_id for update;
   when 'flight' then perform id from public.flight_demo_bookings where id=i.ref_id for update;
  end case;
 end loop;
end $$;
create function private.trip_order_release(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
declare i public.trip_order_items;
begin
 perform private.trip_order_locks(p_order);
 for i in select * from public.trip_order_items where order_id=p_order and ref_id is not null order by kind,ref_id loop
  case i.kind
   when 'hotel' then update public.bookings set payment_status='cancelled',cancelled_at=clock_timestamp(),cancel_reason='trip-order-cancelled' where id=i.ref_id and payment_status='pending';
   when 'tour' then update public.tour_reservations set status='cancelled' where id=i.ref_id and payment_status='unpaid' and status in('requested','confirmed');
   when 'bus' then
    update public.bus_tickets set status='cancelled',cancelled_at=clock_timestamp(),hold_until=null,cancel_reason='trip-order-cancelled' where id=i.ref_id and payment_status='unpaid' and status='held';
    delete from public.bus_ticket_seats where ticket_id=i.ref_id and exists(select 1 from public.bus_tickets where id=i.ref_id and payment_status='unpaid');
   when 'flight' then
    update public.flight_demo_bookings set status='cancelled',cancelled_at=clock_timestamp(),hold_until=null where id=i.ref_id and payment_status='unpaid' and status='held';
    delete from public.flight_demo_seats where booking_id=i.ref_id and exists(select 1 from public.flight_demo_bookings where id=i.ref_id and payment_status='unpaid');
  end case;
 end loop;
end $$;
revoke all on function private.trip_order_release(uuid) from public,anon,authenticated,service_role;
create function private.trip_order_payable(p_order uuid) returns boolean language sql volatile security definer set search_path='' as $$
 select exists(select 1 from public.trip_order_items where order_id=p_order)
 and not exists(select 1 from public.trip_order_items i where i.order_id=p_order and (
  i.ref_id is null or case i.kind
   when 'hotel' then not exists(select 1 from public.bookings b where b.id=i.ref_id and b.payment_status='pending' and b.payment_method='online'
    and b.created_at+interval '30 minutes'>clock_timestamp() and b.fulfillment_status not in('rejected','no_show','guest_cancelled') and public.hotel_takes_bookings(b.hotel_place_id))
   when 'tour' then not exists(select 1 from public.tour_reservations r join public.tour_departures d on d.id=r.departure_id join public.tours t on t.id=d.tour_id join public.tour_operators o on o.id=t.operator_id
    where r.id=i.ref_id and r.status='confirmed' and r.payment_status='unpaid' and r.payment_method='online' and d.starts_at>clock_timestamp() and o.status='approved' and coalesce((public.tour_payment_options(o.id)->>'online')::boolean,false))
   when 'bus' then not exists(select 1 from public.bus_tickets k join public.bus_trips t on t.id=k.trip_id join public.bus_routes r on r.id=t.route_id join public.bus_operators o on o.id=r.operator_id
    where k.id=i.ref_id and k.status='held' and k.payment_status='unpaid' and k.payment_method='online' and not k.is_simulated
    and k.hold_until>clock_timestamp() and t.departs_at>clock_timestamp() and t.status='open' and o.status='approved'
    and (select count(*) from public.bus_ticket_seats s where s.ticket_id=k.id)=cardinality(k.seats))
   when 'flight' then not exists(select 1 from public.flight_demo_bookings k where k.id=i.ref_id and k.status='held' and k.payment_status='unpaid' and k.payment_mode='bank_demo'
    and k.hold_until>clock_timestamp() and not exists(select 1 from public.flight_demo_departures d where d.id=any(k.flight_ids) and d.departs_at<=clock_timestamp())
    and (select count(*) from public.flight_demo_seats s where s.booking_id=k.id)=cardinality(k.flight_ids)*cardinality(k.passengers))
  end));
$$;
create function private.trip_order_json(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; result jsonb;
begin
 select * into o from public.trip_orders where id=p_order for update;
 if o.state='pending' and not private.trip_order_payable(o.id) then perform private.trip_order_release(o.id);update public.trip_orders set state='expired' where id=o.id returning * into o; end if;
 if o.state='awaiting_confirmation' and exists(select 1 from public.trip_order_items i join public.tour_reservations r on r.id=i.ref_id where i.order_id=o.id and i.kind='tour' and r.status not in('requested','confirmed')) then
  update public.trip_orders set state='needs_changes' where id=o.id returning * into o;
 end if;
 select jsonb_agg(to_jsonb(i)||jsonb_build_object('service',case i.kind
  when 'hotel' then (select jsonb_build_object('status',b.fulfillment_status,'payment_status',b.payment_status,'refund_status',b.refund_status,'refund_amount',b.refund_amount,'starts_at',b.check_in,'ends_at',b.check_out,'name',b.hotel_name,'details',b.room_name) from public.bookings b where b.id=i.ref_id)
  when 'tour' then (select jsonb_build_object('status',r.status,'payment_status',r.payment_status,'refund_status',r.refund_status,'refund_amount',r.refund_amount,'starts_at',d.starts_at,'ends_at',d.ends_at,'name',t.title) from public.tour_reservations r join public.tour_departures d on d.id=r.departure_id join public.tours t on t.id=d.tour_id where r.id=i.ref_id)
  when 'bus' then (select jsonb_build_object('status',k.status,'payment_status',k.payment_status,'refund_amount',k.refund_amount,'starts_at',k.snapshot->>'departs_at','ends_at',k.snapshot->>'arrives_at','details',to_jsonb(k.seats)) from public.bus_tickets k where k.id=i.ref_id)
  when 'flight' then (select jsonb_build_object('status',k.status,'payment_status',k.payment_status,'refund_status',k.refund_status,'refund_amount',k.refund_amount,'details',k.legs) from public.flight_demo_bookings k where k.id=i.ref_id)
 end) order by i.position) into result from public.trip_order_items i where i.order_id=o.id;
 return to_jsonb(o)||jsonb_build_object('items',coalesce(result,'[]'::jsonb),'refund_due',o.received_amount-o.allocated_amount-o.refunded_amount,
 'server_now',clock_timestamp());
end $$;
create function public.trip_order_get(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.trip_orders where id=p_order and user_id=auth.uid()) then raise exception 'not-your-order' using errcode='42501'; end if;
 return private.trip_order_json(p_order);
end $$;
create function public.trip_order_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]; id uuid; result jsonb:='[]';
begin
 if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
 select array_agg(q.id) into ids from(select tr.id from public.trip_orders tr where tr.user_id=auth.uid() order by tr.created_at desc limit 50) q;
 foreach id in array coalesce(ids,'{}') loop result:=result||jsonb_build_array(private.trip_order_json(id)); end loop;
 return result;
end $$;
create function public.trip_order_prepare(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; i public.trip_order_items; a jsonb; b public.bookings; j jsonb; rid uuid; amount bigint; transfer bigint; deadline timestamptz; v_title text;
begin
 select * into o from public.trip_orders where id=p_order for update;
 if o.id is null or o.user_id is distinct from auth.uid() then raise exception 'not-your-order' using errcode='42501'; end if;
 if o.state<>'awaiting_confirmation' then return private.trip_order_json(o.id); end if;
 perform private.trip_order_locks(o.id);
 if exists(select 1 from public.trip_order_items it join public.tour_reservations r on r.id=it.ref_id where it.order_id=o.id and it.kind='tour' and r.status<>'confirmed') then return private.trip_order_json(o.id); end if;
 deadline:=clock_timestamp()+interval '30 minutes';
 for i in select * from public.trip_order_items where order_id=o.id order by kind,position loop
  a:=i.args;rid:=i.ref_id;amount:=0;transfer:=0;v_title:=i.title;
  case i.kind
   when 'hotel' then
    b:=public.reserve_partner_room((a->>'room')::uuid,(a->>'checkIn')::date,(a->>'checkOut')::date,(a->>'guests')::int,o.contact->>'name',o.contact->>'phone',o.contact->>'email',(a->>'total')::bigint,i.id,'online');
    rid:=b.id;amount:=b.total_price;transfer:=coalesce(b.transfer_total,amount);v_title:=b.hotel_name;
    deadline:=least(deadline,b.created_at+interval '30 minutes');
   when 'bus' then
    j:=public.bus_reserve((a->>'trip')::uuid,array(select jsonb_array_elements_text(a->'seats')),o.contact->>'name',o.contact->>'phone','online',i.id,(a->>'total')::bigint);
    rid:=(j->>'id')::uuid;
    select total_price,coalesce(transfer_total,total_price),least(deadline,hold_until),snapshot->'operator'->>'name' into amount,transfer,deadline,v_title from public.bus_tickets where id=rid and not is_simulated;
    if amount is null then raise exception 'bank-required'; end if;
   when 'flight' then
    j:=public.flight_demo_reserve_seats((a->>'out')::uuid,(a->>'back')::uuid,array(select jsonb_array_elements_text(a->'names')),o.contact->>'phone',i.id,(a->>'total')::bigint,
      array(select jsonb_array_elements_text(a->'outSeats'))::int[],array(select jsonb_array_elements_text(coalesce(a->'backSeats','[]')))::int[]);
    rid:=(j->>'id')::uuid;
    select total_price,transfer_total,least(deadline,hold_until) into amount,transfer,deadline from public.flight_demo_bookings where id=rid and payment_mode='bank_demo';
    if transfer is null then raise exception 'bank-required'; end if;v_title:='FoodTrip Air Demo';
   when 'tour' then
    select r.total_price,r.total_price,t.title into amount,transfer,v_title from public.tour_reservations r join public.tour_departures d on d.id=r.departure_id join public.tours t on t.id=d.tour_id where r.id=rid and r.status='confirmed' and r.payment_status='unpaid' and r.payment_method='online' and d.starts_at>clock_timestamp();
    if amount is null then raise exception 'tour-not-confirmed'; end if;
  end case;
  update public.trip_order_items set ref_id=rid,total_price=amount,transfer_total=transfer,title=coalesce(v_title,'') where id=i.id;
 end loop;
 if not private.trip_order_payable(o.id) then raise exception 'service-unavailable'; end if;
 update public.trip_orders set state='pending',total_price=(select sum(total_price) from public.trip_order_items where order_id=o.id),
  transfer_total=(select sum(transfer_total) from public.trip_order_items where order_id=o.id),hold_until=deadline where id=o.id;
 return private.trip_order_json(o.id);
end $$;
create function public.trip_order_checkout(p_items jsonb,p_contact jsonb,p_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; x jsonb; a jsonb; pos int:=0; rid uuid; item uuid; fingerprint text;
begin
 if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
 if not exists(select 1 from private.settings where key='trip_orders_enabled' and value='true') then raise exception 'trip-checkout-not-ready'; end if;
 if p_key is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'invalid-items'; end if;
 if length(btrim(coalesce(p_contact->>'name',''))) not between 2 and 150 or length(regexp_replace(coalesce(p_contact->>'phone',''),'[^0-9]','','g')) not between 9 and 15 or length(coalesce(p_contact->>'email',''))>320 then raise exception 'invalid-contact'; end if;
 fingerprint:=md5(jsonb_build_array(p_items,p_contact)::text);
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
 select * into o from public.trip_orders where user_id=auth.uid() and request_key=p_key for update;
 if o.id is not null then
  if o.fingerprint is distinct from fingerprint then raise exception 'request-key-conflict' using errcode='22023'; end if;
  return private.trip_order_json(o.id);
 end if;
 insert into public.trip_orders(user_id,request_key,fingerprint,source,contact) values(auth.uid(),p_key,fingerprint,p_items,p_contact) returning * into o;
 for x in select value from jsonb_array_elements(p_items) loop
  if x->>'kind' not in('hotel','tour','bus','flight') or jsonb_typeof(x->'args') is distinct from 'object' then raise exception 'invalid-items'; end if;
  item:=gen_random_uuid();a:=x->'args';rid:=null;
  if x->>'kind'='tour' then
   rid:=public.tour_reserve_party_with_payment((a->>'departure')::uuid,(a->>'adults')::int,coalesce((a->>'children')::int,0),coalesce((a->>'infants')::int,0),(a->>'lodging')::int,coalesce((a->>'singles')::int,0),p_contact->>'name',p_contact->>'phone',item,(a->>'total')::bigint,'online');
  end if;
  insert into public.trip_order_items(id,order_id,position,kind,args,ref_id,title,total_price)
   values(item,o.id,pos,x->>'kind',a,rid,left(coalesce(x->>'title',''),200),greatest(0,(a->>'total')::bigint));pos:=pos+1;
 end loop;
 update public.trip_orders set total_price=(select sum(total_price) from public.trip_order_items where order_id=o.id) where id=o.id;
 perform public.notify(auth.uid(),'trip.order','Đã tạo đơn chuyến đi','Kiểm tra trạng thái các dịch vụ trước khi thanh toán chung.','/checkout/order/'||o.id,o.id::text);
 return public.trip_order_prepare(o.id);
end $$;
create function public.trip_order_cancel(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; i public.trip_order_items;
begin
 select * into o from public.trip_orders where id=p_order for update;
 if o.id is null or o.user_id is distinct from auth.uid() then raise exception 'not-your-order' using errcode='42501'; end if;
 if o.state='paid' then raise exception 'cancel-services-separately'; end if;
 perform private.trip_order_locks(o.id);
 -- No money is allocated before the whole order can settle; incoming money
 -- remains on this order and is shown as an unallocated refund, never lost.
 perform private.trip_order_release(o.id);
 update public.trip_orders set state='cancelled' where id=o.id;
 return private.trip_order_json(o.id);
end $$;
create function public.trip_order_refund_account(p_order uuid,p_bank text,p_account text,p_holder text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.trip_orders where id=p_order and user_id=auth.uid() and received_amount>allocated_amount+refunded_amount and state<>'pending') then raise exception 'no-pending-refund'; end if;
 if length(btrim(coalesce(p_bank,'')))<2 or coalesce(p_account,'')!~'^[0-9]{6,20}$' or length(btrim(coalesce(p_holder,'')))<2 then raise exception 'invalid-refund-account'; end if;
 update public.trip_orders set refund_bank=left(btrim(p_bank),100),refund_account=p_account,refund_holder=left(btrim(p_holder),150) where id=p_order and user_id=auth.uid();
 return private.trip_order_json(p_order);
end $$;

-- One receipt is allocated only once, in the same transaction as ALL children.
alter function public.apply_sepay_transfer(jsonb,text,boolean) rename to apply_sepay_before_trip_orders;
alter function public.apply_sepay_before_trip_orders(jsonb,text,boolean) set schema private;
revoke all on function private.apply_sepay_before_trip_orders(jsonb,text,boolean) from public,anon,authenticated,service_role;
create function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; i public.trip_order_items; code text; tx bigint; amount bigint; account text; v_outcome text; ledger_id bigint; receipt_ids jsonb; child_code text;
begin
 code:=substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
 select * into o from public.trip_orders where payment_code=code;
 if o.id is null then
  select ord.* into o from public.trip_orders ord join public.trip_order_items it on it.order_id=ord.id
  left join public.bookings b on it.kind='hotel' and b.id=it.ref_id
  left join public.tour_reservations r on it.kind='tour' and r.id=it.ref_id
  left join public.bus_tickets k on it.kind='bus' and k.id=it.ref_id
  left join public.flight_demo_bookings f on it.kind='flight' and f.id=it.ref_id
  where code in(b.payment_code,r.payment_code,k.payment_code,f.payment_code) limit 1;
 end if;
 tx:=(p_tx->>'id')::bigint;
 if tx is not null then perform pg_advisory_xact_lock(tx); end if;
 -- Global duplicate detection includes receipts received under an older code.
 if exists(select 1 from public.trip_order_receipts where id=tx) then return jsonb_build_object('success',true,'duplicate',true,'kind','trip-order'); end if;
 if o.id is null then return private.apply_sepay_before_trip_orders(p_tx,p_expected_account,p_mock); end if;
 amount:=round((p_tx->>'transferAmount')::numeric)::bigint;
 if p_mock is distinct from false or tx is null or tx<=0 or amount is null or amount<0 or amount>100000000000 then raise exception 'invalid-transaction'; end if;
 perform pg_advisory_xact_lock(tx);
 if exists(select 1 from public.trip_order_receipts where id=tx) then return jsonb_build_object('success',true,'duplicate',true,'kind','trip-order'); end if;
 if exists(select 1 from public.payment_transactions where id=tx) then raise exception 'transaction-id-conflict'; end if;
 select * into o from public.trip_orders where id=o.id for update;
 account:=case when nullif(p_tx->>'subAccount','')=p_expected_account then p_tx->>'subAccount' else p_tx->>'accountNumber' end;
 if p_tx->>'transferType' is distinct from 'in' then v_outcome:='outgoing';
 elsif nullif(p_expected_account,'') is null or account is distinct from p_expected_account then v_outcome:='wrong-account';
 else
  update public.trip_orders set received_amount=received_amount+amount where id=o.id returning * into o;
  perform private.trip_order_locks(o.id);
  if o.state='pending' and private.trip_order_payable(o.id) then
   if o.received_amount<o.transfer_total then v_outcome:='underpaid'; else v_outcome:='paid'; end if;
  else
   v_outcome:='refund-review';
   if o.state not in('paid','cancelled','expired') then perform private.trip_order_release(o.id);update public.trip_orders set state='expired' where id=o.id; end if;
  end if;
 end if;
 insert into public.trip_order_receipts(id,order_id,amount,outcome,raw) values(tx,o.id,amount,v_outcome,p_tx);
 if v_outcome='paid' then
  -- Catch a last-second inventory conflict without dropping a bank receipt.
  begin
   select jsonb_agg(id order by id) into receipt_ids from public.trip_order_receipts where order_id=o.id and outcome in('underpaid','paid');
   for i in select * from public.trip_order_items where order_id=o.id order by kind,ref_id loop
    ledger_id:=-nextval('private.trip_allocation_id');
    insert into public.payment_transactions(id,provider,booking_id,reservation_id,bus_ticket_id,flight_demo_booking_id,trip_order_item_id,payment_code,amount,content,account_number,transaction_date,raw,outcome)
    values(ledger_id,'sepay',case when i.kind='hotel' then i.ref_id end,case when i.kind='tour' then i.ref_id end,case when i.kind='bus' then i.ref_id end,case when i.kind='flight' then i.ref_id end,
     i.id,o.payment_code,i.transfer_total,'Phân bổ đơn chuyến đi '||o.id,account,coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,clock_timestamp()),jsonb_build_object('trip_order_id',o.id,'aggregate_transaction_ids',receipt_ids),'paid');
    case i.kind
     when 'hotel' then update public.bookings set payment_status='paid',payment_provider='sepay',payment_txn_ref='TRIP-'||o.id,paid_at=clock_timestamp() where id=i.ref_id;
     when 'tour' then update public.tour_reservations set payment_status='paid',payment_txn_ref='TRIP-'||o.id,paid_at=clock_timestamp() where id=i.ref_id;
     when 'bus' then update public.bus_tickets set status='confirmed',payment_status='paid',payment_txn_ref='TRIP-'||o.id,paid_at=clock_timestamp(),hold_until=null where id=i.ref_id;
     when 'flight' then update public.flight_demo_bookings set status='confirmed',payment_status='paid',bank_received=i.transfer_total,paid_at=clock_timestamp(),hold_until=null where id=i.ref_id;
    end case;
   end loop;
   update public.trip_orders set state='paid',allocated_amount=transfer_total,paid_at=clock_timestamp(),hold_until=null where id=o.id;
   perform public.notify(o.user_id,'trip.paid','Đã thanh toán chuyến đi','Các dịch vụ trong đơn đã nhận thanh toán.','/checkout/order/'||o.id,o.id::text);
  exception when others then
   v_outcome:='refund-review';
   update public.trip_order_receipts set outcome=v_outcome where id=tx;
   perform private.trip_order_release(o.id);
   update public.trip_orders set state='expired' where id=o.id;
  end;
 end if;
 return jsonb_build_object('success',true,'kind','trip-order','outcome',v_outcome,'transactionId',tx);
end $$;

create function public.admin_trip_orders() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(o)||jsonb_build_object('refund_due',o.received_amount-o.allocated_amount-o.refunded_amount,
  'refund_token',md5(jsonb_build_array(o.id,o.received_amount,o.allocated_amount,o.refunded_amount,o.refund_bank,o.refund_account,o.refund_holder)::text)))
  from public.trip_orders o where (received_amount>allocated_amount+refunded_amount and state<>'pending') or state='needs_changes'),'[]');
end $$;
create function public.admin_trip_order_refund(p_order uuid,p_amount bigint,p_token text,p_reference text) returns void language plpgsql security definer set search_path='' as $$
declare o public.trip_orders;
begin
 if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
 select * into o from public.trip_orders where id=p_order for update;
 if o.id is null or p_token is distinct from md5(jsonb_build_array(o.id,o.received_amount,o.allocated_amount,o.refunded_amount,o.refund_bank,o.refund_account,o.refund_holder)::text)
  or o.state='pending' or p_amount<=0 or p_amount is distinct from o.received_amount-o.allocated_amount-o.refunded_amount or o.refund_account is null or length(btrim(coalesce(p_reference,'')))<3 then raise exception 'refund-changed'; end if;
 update public.trip_orders set refunded_amount=refunded_amount+p_amount,refund_log=refund_log||jsonb_build_array(jsonb_build_object('amount',p_amount,'reference',left(btrim(p_reference),200),'at',clock_timestamp())) where id=o.id;
end $$;
create function public.trip_order_payment_snapshot(p_order uuid) returns jsonb language sql security definer set search_path='' as $$ select private.trip_order_json(p_order) $$;
create function public.trip_order_for_service(p_kind text,p_ref uuid) returns uuid language sql stable security definer set search_path='' as $$ select order_id from public.trip_order_items where kind=p_kind and ref_id=p_ref $$;
revoke all on function public.trip_order_payment_snapshot(uuid),public.trip_order_for_service(text,uuid) from public,anon,authenticated;
grant execute on function public.trip_order_payment_snapshot(uuid),public.trip_order_for_service(text,uuid) to service_role;
-- Extend the shared code generator to the new order namespace as well.
do $$ declare f text; begin
 f:=pg_get_functiondef('private.new_payment_code()'::regprocedure);
 execute replace(f,'exit when not exists','exit when not exists(select 1 from public.trip_orders where payment_code=code) and not exists');
end $$;
revoke all on function private.trip_order_locks(uuid),private.trip_order_payable(uuid),private.trip_order_json(uuid) from public,anon,authenticated,service_role;
revoke all on function public.trip_order_get(uuid),public.trip_order_list(),public.trip_order_prepare(uuid),public.trip_order_checkout(jsonb,jsonb,uuid),public.trip_order_cancel(uuid),public.trip_order_refund_account(uuid,text,text,text),public.admin_trip_orders(),public.admin_trip_order_refund(uuid,bigint,text,text) from public,anon;
grant execute on function public.trip_order_get(uuid),public.trip_order_list(),public.trip_order_prepare(uuid),public.trip_order_checkout(jsonb,jsonb,uuid),public.trip_order_cancel(uuid),public.trip_order_refund_account(uuid,text,text,text),public.admin_trip_orders(),public.admin_trip_order_refund(uuid,bigint,text,text) to authenticated;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;
-- Keep unallocated cash visible to operations without counting allocated money twice.
alter function public.admin_ecosystem_operations() rename to admin_ecosystem_before_trip_orders;
alter function public.admin_ecosystem_before_trip_orders() set schema private;
revoke all on function private.admin_ecosystem_before_trip_orders() from public,anon,authenticated,service_role;
create function public.admin_ecosystem_operations() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare j jsonb; delta bigint; exceptions bigint; refunded bigint; due bigint; tasks jsonb; n int; aged int;
begin
 if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
 j:=private.admin_ecosystem_before_trip_orders();
 select coalesce(sum(received_amount-allocated_amount),0),coalesce(sum(received_amount-allocated_amount) filter(where state<>'pending'),0),coalesce(sum(refunded_amount),0),
  coalesce(sum(received_amount-allocated_amount-refunded_amount) filter(where state<>'pending'),0)
 into delta,exceptions,refunded,due from public.trip_orders;
 j:=jsonb_set(j,'{finance,received}',to_jsonb((j->'finance'->>'received')::bigint+delta));
 j:=jsonb_set(j,'{finance,exception_receipts}',to_jsonb((j->'finance'->>'exception_receipts')::bigint+exceptions));
 j:=jsonb_set(j,'{finance,refunded}',to_jsonb((j->'finance'->>'refunded')::bigint+refunded));
 j:=jsonb_set(j,'{finance,refund_pending}',to_jsonb((j->'finance'->>'refund_pending')::bigint+due));
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind','refund','title','Đơn chuyến đi','code',o.payment_code,
  'amount',o.received_amount-o.allocated_amount-o.refunded_amount,'since',o.refund_started_at,'needs_account',o.refund_account is null,
  'href','/admin?tab=operations#trip-orders')),'[]'),count(*)::int,count(*) filter(where o.refund_started_at<clock_timestamp()-interval '48 hours')::int
 into tasks,n,aged from public.trip_orders o where o.state<>'pending' and o.received_amount>o.allocated_amount+o.refunded_amount;
 j:=jsonb_set(j,'{tasks}',tasks||coalesce(j->'tasks','[]'));
 j:=jsonb_set(j,'{totals,total}',to_jsonb((j->'totals'->>'total')::int+n));
 j:=jsonb_set(j,'{totals,refunds}',to_jsonb((j->'totals'->>'refunds')::int+n));
 j:=jsonb_set(j,'{totals,aged_refunds}',to_jsonb((j->'totals'->>'aged_refunds')::int+aged));
 return j;
end $$;
revoke all on function public.admin_ecosystem_operations() from public,anon;
grant execute on function public.admin_ecosystem_operations() to authenticated;
create function private.trip_order_refund_clock() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.received_amount>new.allocated_amount+new.refunded_amount and new.state<>'pending' then
  new.refund_started_at:=coalesce(old.refund_started_at,clock_timestamp());
 else new.refund_started_at:=null; end if;
 return new;
end $$;
create trigger trip_order_refund_clock before update on public.trip_orders for each row execute function private.trip_order_refund_clock();
revoke all on function private.trip_order_refund_clock() from public,anon,authenticated,service_role;
create function public.refresh_trip_orders() returns int language plpgsql security definer set search_path='' as $$
declare o public.trip_orders; n int:=0;
begin
 for o in select * from public.trip_orders tr where (tr.state='pending' and tr.hold_until<=clock_timestamp()) or (tr.state='awaiting_confirmation' and exists(select 1 from public.trip_order_items it join public.tour_reservations r on r.id=it.ref_id where it.order_id=tr.id and it.kind='tour' and r.status not in('requested','confirmed'))) order by tr.created_at limit 500 for update of tr skip locked loop
  perform private.trip_order_json(o.id);n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.refresh_trip_orders() from public,anon,authenticated;
grant execute on function public.refresh_trip_orders() to service_role;
select cron.schedule('ft-refresh-trip-orders','* * * * *','select public.refresh_trip_orders()');
do $$ declare f text; begin
 f:=pg_get_functiondef('public.admin_runtime_status()'::regprocedure);
 execute replace(f,'''ft-expire-flight-demo-holds'']','''ft-expire-flight-demo-holds'',''ft-refresh-trip-orders'']');
end $$;

notify pgrst,'reload schema';
commit;
