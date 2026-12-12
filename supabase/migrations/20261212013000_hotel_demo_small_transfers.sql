begin;
set local lock_timeout='5s';
insert into private.settings(key,value) values('demo_hotel_transfer_divisor','1000') on conflict(key) do update set value=excluded.value;
alter table public.bookings add column transfer_total bigint check(transfer_total>0 and transfer_total<=total_price);
create function private.hotel_demo_transfer() returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.transfer_total:=null;
  if new.payment_method='online' and exists(select 1 from private.settings where key='demo_hotel_transfer_divisor' and value='1000') then
    new.transfer_total:=greatest(1,ceil(new.total_price::numeric/1000)::bigint);
  end if;
  return new;
end $$;
create trigger zz_hotel_demo_transfer before insert on public.bookings for each row execute function private.hotel_demo_transfer();
create function public.hotel_partial_payment_requires_review(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.bookings b join public.payment_transactions p on p.booking_id=b.id
    where b.id=p_id and b.user_id=auth.uid() and b.transfer_total is not null and p.provider='sepay' and p.outcome='underpaid')
$$;
revoke all on function public.hotel_partial_payment_requires_review(uuid) from public,anon;
grant execute on function public.hotel_partial_payment_requires_review(uuid) to authenticated;
create function private.hotel_partial_expiry_refund() returns trigger language plpgsql security definer set search_path='' as $$
declare received bigint;
begin
  if new.transfer_total is not null and new.payment_status='cancelled' and old.payment_status='pending' then
    select coalesce(sum(amount),0) into received from public.payment_transactions where booking_id=new.id and provider='sepay' and outcome='underpaid';
    if received>0 then new.refund_amount:=received;new.refund_status:='pending';new.cancelled_at:=coalesce(new.cancelled_at,clock_timestamp()); end if;
  end if;
  return new;
end $$;
create trigger zz_hotel_partial_expiry_refund before update of payment_status on public.bookings for each row execute function private.hotel_partial_expiry_refund();
update public.bookings b set transfer_total=greatest(1,ceil(total_price::numeric/1000)::bigint)
  where payment_method='online' and payment_status='pending' and not exists(select 1 from public.payment_transactions p where p.booking_id=b.id);
do $patch$
declare f text;
begin
  f:=pg_get_functiondef('public.bookings_guard_client_update()'::regprocedure);
  if position('if new.user_id' in f)=0 then raise exception 'booking-guard-missing'; end if;
  execute replace(f,'if new.user_id','if new.transfer_total is distinct from old.transfer_total or new.user_id');
  f:=pg_get_functiondef('public.bookings_guard_client_update()'::regprocedure);
  execute replace(f,'if new.transfer_total',$p$if new.payment_status='cancelled' and old.payment_status='pending' and public.hotel_partial_payment_requires_review(old.id) then raise exception 'payment-in-progress' using errcode='22023'; end if; if new.transfer_total$p$);
  f:=pg_get_functiondef('private.apply_sepay_transfer_live(jsonb,text,boolean)'::regprocedure);
  if position('v_received<b.total_price' in f)=0 then raise exception 'hotel-payment-formula-missing'; end if;
  execute replace(f,'v_received<b.total_price','v_received<coalesce(b.transfer_total,b.total_price)');
  f:=pg_get_functiondef('public.booking_refund_quote(uuid)'::regprocedure);
  if position('round(b.total_price * v_pct' in f)=0 then raise exception 'hotel-refund-formula-missing'; end if;
  execute replace(f,'round(b.total_price * v_pct','round(coalesce(b.transfer_total,b.total_price) * v_pct');
  f:=pg_get_functiondef('public.bookings_refund_on_reject()'::regprocedure);
  if position('new.total_price' in f)=0 then raise exception 'hotel-reject-formula-missing'; end if;
  execute replace(f,'new.total_price','coalesce(new.transfer_total,new.total_price)');
  f:=pg_get_functiondef('public.stay_settleable(uuid,date)'::regprocedure);
  if position('r.total_price := r.total_price - r.refund_amount' in f)=0 then raise exception 'hotel-settlement-formula-missing'; end if;
  f:=replace(f,'b.total_price > b.refund_amount','coalesce(b.transfer_total,b.total_price) > b.refund_amount');
  execute replace(f,'r.total_price := r.total_price - r.refund_amount','r.total_price := coalesce(r.transfer_total,r.total_price) - r.refund_amount');
  f:=pg_get_functiondef('public.bookings_notify()'::regprocedure);
  execute replace(f,'public.vnd(new.total_price)','public.vnd(coalesce(new.transfer_total,new.total_price))');
end $patch$;
revoke all on function private.hotel_demo_transfer() from public,anon,authenticated,service_role;
revoke all on function private.hotel_partial_expiry_refund() from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
