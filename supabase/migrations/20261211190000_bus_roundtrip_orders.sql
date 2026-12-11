-- One customer payment, two operator tickets. Existing ticket-based manifests
-- and settlements allocate each leg to its own operator without double revenue.
begin;
set local lock_timeout='5s';
set local statement_timeout='90s';
create table public.bus_roundtrip_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  request_key uuid not null,
  out_ticket uuid not null references public.bus_tickets(id),
  back_ticket uuid not null references public.bus_tickets(id),
  total_price bigint not null check(total_price>0),
  payment_code text not null unique,
  is_simulated boolean not null,
  created_at timestamptz not null default now(),
  unique(user_id,request_key), unique(out_ticket), unique(back_ticket), check(out_ticket<>back_ticket)
);
alter table public.bus_roundtrip_orders enable row level security;
revoke all on public.bus_roundtrip_orders from anon,authenticated;
grant select on public.bus_roundtrip_orders to service_role;
alter table public.bus_tickets add column roundtrip_id uuid references public.bus_roundtrip_orders(id);
create index bus_tickets_roundtrip_idx on public.bus_tickets(roundtrip_id);
alter table public.payment_transactions add column bus_roundtrip_id uuid references public.bus_roundtrip_orders(id);
create index payment_transactions_roundtrip_idx on public.payment_transactions(bus_roundtrip_id);

create or replace function private.new_payment_code() returns text
language plpgsql volatile security definer set search_path='' as $$
declare code text;
begin
  loop
    code:='FT'||upper(substr(md5(gen_random_uuid()::text),1,10));
    exit when not exists(select 1 from public.bookings where payment_code=code)
      and not exists(select 1 from public.tour_reservations where payment_code=code)
      and not exists(select 1 from public.bus_tickets where payment_code=code)
      and not exists(select 1 from public.bus_roundtrip_orders where payment_code=code);
  end loop;
  return code;
end $$;
alter function private.bus_ticket_json(public.bus_tickets) rename to bus_ticket_json_single;
create function private.bus_ticket_json(k public.bus_tickets) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.bus_ticket_json_single(k)||jsonb_build_object('roundtrip_id',k.roundtrip_id)
$$;
revoke all on function private.bus_ticket_json(public.bus_tickets),private.bus_ticket_json_single(public.bus_tickets) from public,anon,authenticated;

create function private.bus_roundtrip_json(g public.bus_roundtrip_orders) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',g.id,'total_price',g.total_price,'payment_code',g.payment_code,'created_at',g.created_at,'is_simulated',g.is_simulated,
    'tickets',jsonb_agg(private.bus_ticket_json(k) order by case when k.id=g.out_ticket then 0 else 1 end),
    'status',case when bool_and(k.status in ('confirmed','boarded','no_show')) then 'confirmed'
      when bool_and(k.status='held') then 'held' when bool_and(k.status='expired') then 'expired'
      when bool_and(k.status in ('cancelled','expired')) then 'cancelled' else 'partial' end,
    'payment_status',case when bool_or(k.payment_status='refund_pending') then 'refund_pending'
      when bool_and(k.payment_status='refunded') then 'refunded'
      when bool_or(k.payment_status='refunded') then 'partially_refunded'
      when bool_and(k.payment_status='paid') then 'paid' else 'unpaid' end,
    'hold_until',min(k.hold_until),'refund_amount',sum(k.refund_amount),
    'refund_account_set',coalesce(bool_and(k.refund_account is not null) filter(where k.payment_status='refund_pending'),true))
  from public.bus_tickets k where k.id in (g.out_ticket,g.back_ticket)
$$;
revoke all on function private.bus_roundtrip_json(public.bus_roundtrip_orders) from public,anon,authenticated;

create function public.bus_reserve_roundtrip(p_out uuid,p_back uuid,p_out_seats text[],p_back_seats text[],p_name text,p_phone text,p_key uuid,p_out_total bigint,p_back_total bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; a public.bus_trips; b public.bus_trips; ja jsonb; jb jsonb; ka jsonb; kb jsonb;
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  if p_key is null then raise exception 'invalid-request' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||p_key::text,0));
  select * into g from public.bus_roundtrip_orders where user_id=auth.uid() and request_key=p_key;
  if g.id is not null then
    if not exists(select 1 from public.bus_tickets where id=g.out_ticket and trip_id=p_out and seats=(select array_agg(s order by s) from unnest(p_out_seats) s))
      or not exists(select 1 from public.bus_tickets where id=g.back_ticket and trip_id=p_back and seats=(select array_agg(s order by s) from unnest(p_back_seats) s)) then raise exception 'request-key-conflict' using errcode='22023'; end if;
    perform public.bus_expire_holds(); return private.bus_roundtrip_json(g);
  end if;
  if p_out is null or p_back is null or p_out=p_back or coalesce(cardinality(p_out_seats),0) not between 1 and 10
    or cardinality(p_out_seats) is distinct from cardinality(p_back_seats) then raise exception 'invalid-seats' using errcode='22023'; end if;
  perform public.bus_expire_holds();
  perform id from public.bus_trips where id in (p_out,p_back) order by id for update;
  select * into a from public.bus_trips where id=p_out;
  select * into b from public.bus_trips where id=p_back;
  if a.id is null or b.id is null then raise exception 'trip-unavailable' using errcode='22023'; end if;
  ja:=private.bus_trip_json(a); jb:=private.bus_trip_json(b);
  if ja->'route'->>'from_stop' is distinct from jb->'route'->>'to_stop'
    or ja->'route'->>'to_stop' is distinct from jb->'route'->>'from_stop'
    or b.departs_at<=(ja->>'arrives_at')::timestamptz then raise exception 'invalid-roundtrip' using errcode='22023'; end if;
  if not coalesce((ja->'payment'->>'online')::boolean,false) or not coalesce((jb->'payment'->>'online')::boolean,false)
    or coalesce((ja->'operator'->>'is_simulated')::boolean,false) is distinct from coalesce((jb->'operator'->>'is_simulated')::boolean,false) then raise exception 'roundtrip-payment-unavailable' using errcode='22023'; end if;
  ka:=public.bus_reserve(p_out,p_out_seats,p_name,p_phone,'online',gen_random_uuid(),p_out_total);
  kb:=public.bus_reserve(p_back,p_back_seats,p_name,p_phone,'online',gen_random_uuid(),p_back_total);
  insert into public.bus_roundtrip_orders(user_id,request_key,out_ticket,back_ticket,total_price,payment_code,is_simulated)
    values(auth.uid(),p_key,(ka->>'id')::uuid,(kb->>'id')::uuid,(ka->>'total_price')::bigint+(kb->>'total_price')::bigint,
      private.new_payment_code(),coalesce((ka->>'is_simulated')::boolean,false)) returning * into g;
  update public.bus_tickets set roundtrip_id=g.id where id in (g.out_ticket,g.back_ticket);
  return private.bus_roundtrip_json(g);
end $$;

create function public.bus_roundtrip_ticket(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders;
begin
  perform public.bus_expire_holds();
  select * into g from public.bus_roundtrip_orders where id=p_order;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  return private.bus_roundtrip_json(g);
end $$;
create function public.bus_my_roundtrips() returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'login-required' using errcode='42501'; end if;
  perform public.bus_expire_holds();
  return coalesce((select jsonb_agg(private.bus_roundtrip_json(g) order by g.created_at desc) from public.bus_roundtrip_orders g where user_id=auth.uid()),'[]'::jsonb);
end $$;

-- Grouped tickets cannot be paid or cancelled separately by the customer.
alter function public.bus_cancel_ticket(uuid,text,text,text,text) rename to bus_cancel_ticket_single;
alter function public.bus_cancel_ticket_single(uuid,text,text,text,text) set schema private;
revoke all on function private.bus_cancel_ticket_single(uuid,text,text,text,text) from public,anon,authenticated,service_role;
create function public.bus_cancel_ticket(p_ticket uuid,p_reason text,p_bank text,p_account text,p_holder text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.bus_tickets where id=p_ticket and user_id=auth.uid() and roundtrip_id is not null) then raise exception 'roundtrip-required' using errcode='22023'; end if;
  return private.bus_cancel_ticket_single(p_ticket,p_reason,p_bank,p_account,p_holder);
end $$;
alter function public.bus_confirm_simulated_payment(uuid) rename to bus_confirm_simulated_payment_single;
alter function public.bus_confirm_simulated_payment_single(uuid) set schema private;
revoke all on function private.bus_confirm_simulated_payment_single(uuid) from public,anon,authenticated,service_role;
create function public.bus_confirm_simulated_payment(p_ticket uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.bus_tickets where id=p_ticket and user_id=auth.uid() and roundtrip_id is not null) then raise exception 'roundtrip-required' using errcode='22023'; end if;
  return private.bus_confirm_simulated_payment_single(p_ticket);
end $$;
create function public.bus_confirm_simulated_roundtrip(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders;
begin
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  if not g.is_simulated then raise exception 'not-simulated-ticket' using errcode='22023'; end if;
  perform id from public.bus_tickets where id in (g.out_ticket,g.back_ticket) order by id for update;
  perform private.bus_confirm_simulated_payment_single(g.out_ticket);
  perform private.bus_confirm_simulated_payment_single(g.back_ticket);
  return private.bus_roundtrip_json(g);
end $$;

create function private.bus_roundtrip_quote(g public.bus_roundtrip_orders) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare k public.bus_tickets; q jsonb; total bigint:=0; ids uuid[]:='{}';
begin
  for k in select * from public.bus_tickets where id in (g.out_ticket,g.back_ticket) order by id loop
    q:=private.bus_refund_for(k);
    if (q->>'cancellable')::boolean then ids:=array_append(ids,k.id); total:=total+(q->>'refund')::bigint; end if;
  end loop;
  return jsonb_build_object('cancellable',cardinality(ids)>0,'ticket_ids',to_jsonb(ids),'refund',total,'is_simulated',g.is_simulated);
end $$;
revoke all on function private.bus_roundtrip_quote(public.bus_roundtrip_orders) from public,anon,authenticated;
create function public.bus_roundtrip_refund_quote(p_order uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders;
begin
  perform public.bus_expire_holds();
  select * into g from public.bus_roundtrip_orders where id=p_order;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  return private.bus_roundtrip_quote(g);
end $$;
create function public.bus_cancel_roundtrip(p_order uuid,p_reason text,p_bank text,p_account text,p_holder text) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; q jsonb; item jsonb;
begin
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  perform id from public.bus_tickets where id in (g.out_ticket,g.back_ticket) order by id for update;
  q:=private.bus_roundtrip_quote(g);
  if not (q->>'cancellable')::boolean then
    if not exists(select 1 from public.bus_tickets where id in (g.out_ticket,g.back_ticket) and status not in ('cancelled','expired')) then return private.bus_roundtrip_json(g); end if;
    raise exception 'too-late' using errcode='22023';
  end if;
  for item in select * from jsonb_array_elements(q->'ticket_ids') loop
    perform private.bus_cancel_ticket_single((item#>>'{}')::uuid,p_reason,p_bank,p_account,p_holder);
  end loop;
  return private.bus_roundtrip_json(g);
end $$;
alter function public.bus_set_refund_account(uuid,text,text,text) rename to bus_set_refund_account_single;
alter function public.bus_set_refund_account_single(uuid,text,text,text) set schema private;
revoke all on function private.bus_set_refund_account_single(uuid,text,text,text) from public,anon,authenticated,service_role;
create function public.bus_set_refund_account(p_ticket uuid,p_bank text,p_account text,p_holder text) returns void language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.bus_tickets where id=p_ticket and user_id=auth.uid() and roundtrip_id is not null) then raise exception 'roundtrip-required' using errcode='22023'; end if;
  perform private.bus_set_refund_account_single(p_ticket,p_bank,p_account,p_holder);
end $$;
revoke all on function public.bus_set_refund_account(uuid,text,text,text) from public,anon;
grant execute on function public.bus_set_refund_account(uuid,text,text,text) to authenticated;
create function public.bus_roundtrip_refund_account(p_order uuid,p_bank text,p_account text,p_holder text) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; k public.bus_tickets;
begin
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null or g.user_id is distinct from auth.uid() then raise exception 'not-your-ticket' using errcode='42501'; end if;
  for k in select * from public.bus_tickets where id in (g.out_ticket,g.back_ticket) and payment_status='refund_pending' order by id for update loop
    perform private.bus_set_refund_account_single(k.id,p_bank,p_account,p_holder);
  end loop;
  return private.bus_roundtrip_json(g);
end $$;

-- Keep grouped refunds out of the single-ticket queue: one bank transfer and
-- one reference settle all pending legs of that order together.
alter function public.admin_bus_refunds() rename to admin_bus_refunds_single;
alter function public.admin_bus_refunds_single() set schema private;
revoke all on function private.admin_bus_refunds_single() from public,anon,authenticated,service_role;
create function public.admin_bus_refunds() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(x) from jsonb_array_elements(private.admin_bus_refunds_single()) x
    where exists(select 1 from public.bus_tickets k where k.id=(x->>'id')::uuid and k.roundtrip_id is null)),'[]'::jsonb);
end $$;
create function public.admin_bus_roundtrip_refunds() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id',g.id,'payment_code',g.payment_code,'refund_amount',sum(k.refund_amount),
      'passenger_name',min(k.passenger_name),'bank',min(k.refund_bank),'account',min(k.refund_account),'holder',min(k.refund_holder),
      'account_ready',bool_and(k.refund_account is not null) and count(distinct(k.refund_bank,k.refund_account,k.refund_holder))=1) as x
    from public.bus_roundtrip_orders g join public.bus_tickets k on k.roundtrip_id=g.id
    where k.payment_status='refund_pending' group by g.id) pending),'[]'::jsonb);
end $$;
alter function public.admin_complete_bus_refund(uuid,text) rename to admin_complete_bus_refund_single;
alter function public.admin_complete_bus_refund_single(uuid,text) set schema private;
revoke all on function private.admin_complete_bus_refund_single(uuid,text) from public,anon,authenticated,service_role;
create function public.admin_complete_bus_refund(p_ticket uuid,p_reference text) returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  if exists(select 1 from public.bus_tickets where id=p_ticket and roundtrip_id is not null) then raise exception 'roundtrip-required' using errcode='22023'; end if;
  perform private.admin_complete_bus_refund_single(p_ticket,p_reference);
end $$;
revoke all on function public.admin_complete_bus_refund(uuid,text) from public,anon;
grant execute on function public.admin_complete_bus_refund(uuid,text) to authenticated;
create function public.admin_complete_bus_roundtrip_refund(p_order uuid,p_reference text) returns void language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; k public.bus_tickets;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_reference,'')))<3 then raise exception 'invalid-reference' using errcode='22023'; end if;
  select * into g from public.bus_roundtrip_orders where id=p_order for update;
  if g.id is null then raise exception 'not-found' using errcode='P0002'; end if;
  perform id from public.bus_tickets where roundtrip_id=g.id order by id for update;
  if exists(select 1 from public.bus_tickets where roundtrip_id=g.id and payment_status='refund_pending' and refund_account is null)
    or (select count(distinct(refund_bank,refund_account,refund_holder)) from public.bus_tickets where roundtrip_id=g.id and payment_status='refund_pending')>1 then raise exception 'refund-account-required' using errcode='22023'; end if;
  for k in select * from public.bus_tickets where roundtrip_id=g.id and payment_status='refund_pending' loop
    perform private.admin_complete_bus_refund_single(k.id,p_reference);
  end loop;
end $$;

-- The group code is processed atomically; ordinary bookings retain their
-- existing processor. A receipt belongs to the order, not duplicated per leg.
alter function public.apply_sepay_transfer(jsonb,text,boolean) rename to apply_sepay_transfer_single;
alter function public.apply_sepay_transfer_single(jsonb,text,boolean) set schema private;
revoke all on function private.apply_sepay_transfer_single(jsonb,text,boolean) from public,anon,authenticated,service_role;
create function public.apply_sepay_transfer(p_tx jsonb,p_expected_account text,p_mock boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.bus_roundtrip_orders; k public.bus_tickets; existing public.payment_transactions;
  code text; tx_id bigint; v_amount bigint; received bigint; account text; v_outcome text; child_code boolean:=false;
begin
  code:=substring(upper(coalesce(p_tx->>'code','')||' '||coalesce(p_tx->>'content','')||' '||coalesce(p_tx->>'description','')) from 'FT[A-Z0-9]{10}');
  select * into g from public.bus_roundtrip_orders where payment_code=code;
  if g.id is null then
    select o.* into g from public.bus_roundtrip_orders o join public.bus_tickets bt on bt.roundtrip_id=o.id where bt.payment_code=code;
    child_code:=g.id is not null;
    if g.id is null then return private.apply_sepay_transfer_single(p_tx,p_expected_account,p_mock); end if;
  end if;
  if g.is_simulated then return jsonb_build_object('success',true,'outcome','simulation-ticket','kind','bus-roundtrip','mock',p_mock); end if;
  tx_id:=(p_tx->>'id')::bigint; v_amount:=round((p_tx->>'transferAmount')::numeric)::bigint;
  if p_mock is distinct from false or tx_id is null or tx_id<=0 or v_amount is null or v_amount<0 or v_amount>100000000000 then raise exception 'invalid-transaction' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(tx_id);
  select * into existing from public.payment_transactions where id=tx_id;
  if existing.id is not null then
    if existing.provider<>'sepay' then raise exception 'transaction-id-conflict'; end if;
    return jsonb_build_object('success',true,'duplicate',true,'outcome',existing.outcome,'transactionId',tx_id);
  end if;
  perform 1 from public.bus_roundtrip_orders where id=g.id for update;
  perform public.bus_expire_holds();
  perform id from public.bus_tickets where roundtrip_id=g.id order by id for update;
  account:=case when nullif(p_tx->>'subAccount','')=p_expected_account then p_tx->>'subAccount' else p_tx->>'accountNumber' end;
  if p_tx->>'transferType' is distinct from 'in' then v_outcome:='outgoing';
  elsif p_expected_account is null or account is distinct from p_expected_account then v_outcome:='wrong-account';
  elsif child_code then v_outcome:='not-pending';
  elsif (select count(*) from public.bus_tickets where roundtrip_id=g.id and id in (g.out_ticket,g.back_ticket))<>2
    or (select sum(total_price) from public.bus_tickets where roundtrip_id=g.id) is distinct from g.total_price
    then raise exception 'invalid-roundtrip-order';
  elsif exists(select 1 from public.bus_tickets bt join public.bus_trips tr on tr.id=bt.trip_id
    where bt.roundtrip_id=g.id and (tr.status<>'open' or tr.departs_at<=now())) then v_outcome:='not-pending';
  elsif exists(select 1 from public.bus_tickets where roundtrip_id=g.id and (payment_status<>'unpaid' or status not in ('held','expired'))) then v_outcome:='not-pending';
  else
    select coalesce(sum(t.amount),0)+v_amount into received from public.payment_transactions t where t.bus_roundtrip_id=g.id and t.provider='sepay' and t.outcome='underpaid';
    v_outcome:=case when received<g.total_price then 'underpaid' else 'paid' end;
    if v_outcome='paid' then
      begin
        insert into public.bus_ticket_seats(trip_id,seat_code,ticket_id)
          select bt.trip_id,s,bt.id from public.bus_tickets bt cross join lateral unnest(bt.seats) s where bt.roundtrip_id=g.id
            and not exists(select 1 from public.bus_ticket_seats x where x.trip_id=bt.trip_id and x.seat_code=s and x.ticket_id=bt.id);
      exception when unique_violation then v_outcome:='seats-gone'; end;
      if v_outcome='paid' then
        update public.bus_tickets set status='confirmed',payment_status='paid',hold_until=null,
          paid_at=coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()),payment_txn_ref='SEPAY-GROUP-'||tx_id where roundtrip_id=g.id;
        update public.payment_transactions set outcome='paid-partial' where bus_roundtrip_id=g.id and provider='sepay' and outcome='underpaid';
        for k in select * from public.bus_tickets where roundtrip_id=g.id loop
          perform private.bus_notify_operator((k.snapshot->'operator'->>'id')::uuid,'bus.paid','Vé khứ hồi đã thanh toán',k.passenger_name||' · Ghế '||array_to_string(k.seats,', '),k.id::text);
        end loop;
        perform public.notify(g.user_id,'bus.confirmed','Đã thanh toán vé xe khứ hồi','Cả lượt đi và lượt về đã được xác nhận.','/bus/roundtrip/ticket/'||g.id,g.id::text);
      end if;
    end if;
  end if;
  insert into public.payment_transactions(id,provider,bus_roundtrip_id,payment_code,amount,content,reference_code,account_number,gateway,transaction_date,raw,outcome)
    values(tx_id,'sepay',g.id,code,v_amount,left(p_tx->>'content',2000),left(p_tx->>'referenceCode',200),account,left(p_tx->>'gateway',100),coalesce(nullif(p_tx->>'transactionDate','')::timestamptz,now()),p_tx,v_outcome);
  return jsonb_build_object('success',true,'outcome',v_outcome,'kind','bus-roundtrip','transactionId',tx_id);
end $$;
revoke all on function public.apply_sepay_transfer(jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.apply_sepay_transfer(jsonb,text,boolean) to service_role;

revoke all on function public.bus_reserve_roundtrip(uuid,uuid,text[],text[],text,text,uuid,bigint,bigint),public.bus_roundtrip_ticket(uuid),public.bus_my_roundtrips(),public.bus_cancel_ticket(uuid,text,text,text,text),public.bus_confirm_simulated_payment(uuid),public.bus_confirm_simulated_roundtrip(uuid),public.bus_roundtrip_refund_quote(uuid),public.bus_cancel_roundtrip(uuid,text,text,text,text),public.bus_roundtrip_refund_account(uuid,text,text,text),public.admin_bus_refunds(),public.admin_bus_roundtrip_refunds(),public.admin_complete_bus_roundtrip_refund(uuid,text) from public,anon;
grant execute on function public.bus_reserve_roundtrip(uuid,uuid,text[],text[],text,text,uuid,bigint,bigint),public.bus_roundtrip_ticket(uuid),public.bus_my_roundtrips(),public.bus_cancel_ticket(uuid,text,text,text,text),public.bus_confirm_simulated_payment(uuid),public.bus_confirm_simulated_roundtrip(uuid),public.bus_roundtrip_refund_quote(uuid),public.bus_cancel_roundtrip(uuid,text,text,text,text),public.bus_roundtrip_refund_account(uuid,text,text,text),public.admin_bus_refunds(),public.admin_bus_roundtrip_refunds(),public.admin_complete_bus_roundtrip_refund(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
