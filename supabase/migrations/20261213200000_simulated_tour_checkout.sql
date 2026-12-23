begin;
set local lock_timeout='5s';

-- Explicit fixture identities from demo-community-seed and demo-seed.
-- Both the partner and its original applicant must match.
create table if not exists private.simulated_tour_operators (
 operator_id uuid primary key, applicant_id uuid not null
);
revoke all on private.simulated_tour_operators from public,anon,authenticated,service_role;
insert into private.simulated_tour_operators values
 ('d4000000-0000-4000-8000-000000000022','d1000000-0000-4000-8000-000000000019'),
 ('d4000000-0000-4000-8000-000000000052','d1000000-0000-4000-8000-000000000049'),
 ('d4000000-0000-4000-8000-000000000082','d1000000-0000-4000-8000-000000000079'),
 ('d4000000-0000-4000-8000-000000000108','d1000000-0000-4000-8000-000000000105'),
 ('d4000000-0000-4000-8000-000000000138','d1000000-0000-4000-8000-000000000135'),
 ('d4000000-0000-4000-8000-000000000168','d1000000-0000-4000-8000-000000000165'),
 ('d4000000-0000-4000-8000-000000000198','d1000000-0000-4000-8000-000000000195'),
 ('d4000000-0000-4000-8000-000000000228','d1000000-0000-4000-8000-000000000225'),
 ('d4000000-0000-4000-8000-000000000258','d1000000-0000-4000-8000-000000000255'),
 ('d4000000-0000-4000-8000-000000000288','d1000000-0000-4000-8000-000000000285'),
 ('d4000000-0000-4000-8000-000000000318','d1000000-0000-4000-8000-000000000315'),
 ('d4000000-0000-4000-8000-000000000348','d1000000-0000-4000-8000-000000000345'),
 ('d4000000-0000-4000-8000-000000000954','d1000000-0000-4000-8000-000000000951'),
 ('d4000000-0000-4000-8000-000000000974','d1000000-0000-4000-8000-000000000971'),
 ('d4000000-0000-4000-8000-000000000994','d1000000-0000-4000-8000-000000000991'),
 ('d4000000-0000-4000-8000-000000001014','d1000000-0000-4000-8000-000000001011'),
 ('d4000000-0000-4000-8000-000000001034','d1000000-0000-4000-8000-000000001031'),
 ('d4000000-0000-4000-8000-000000001054','d1000000-0000-4000-8000-000000001051'),
 ('d4000000-0000-4000-8000-000000001074','d1000000-0000-4000-8000-000000001071'),
 ('d4000000-0000-4000-8000-000000001094','d1000000-0000-4000-8000-000000001091'),
 ('d4000000-0000-4000-8000-000000001114','d1000000-0000-4000-8000-000000001111'),
 ('d4000000-0000-4000-8000-000000001134','d1000000-0000-4000-8000-000000001131'),
 ('d0000000-0000-4000-8000-000000000201','d0000000-0000-4000-8000-000000000003')
on conflict do nothing;

-- Reservation total_price is the amount used by QR, bank settlement, refunds,
-- notifications and partner statements. Keep the original quote separately.
alter table public.tour_reservations add column if not exists catalogue_price bigint;
create or replace function private.confirm_simulated_tour() returns trigger
language plpgsql security definer set search_path='' as $$
declare d public.tour_departures;
begin
 if new.status<>'requested' or new.payment_status<>'unpaid' then return new; end if;
 select dep.* into d from public.tour_departures dep
 join public.tours t on t.id=dep.tour_id
 join public.tour_operators o on o.id=t.operator_id
 join private.simulated_tour_operators s on s.operator_id=o.id and s.applicant_id=o.applicant_id
 where dep.id=new.departure_id and t.published and o.status='approved'
 and o.suspended_at is null for update of dep;
 if not found then return new; end if;
 if d.status<>'open' or d.starts_at<=clock_timestamp() then raise exception 'departure-unavailable'; end if;
 if public.tour_seats_left(d.id)<new.seats then raise exception 'tour-sold-out'; end if;
 new.catalogue_price:=new.total_price;
 new.total_price:=greatest(1,ceil(new.catalogue_price::numeric/1000)::bigint);
 new.status:='confirmed';
 return new;
end $$;
revoke all on function private.confirm_simulated_tour() from public,anon,authenticated,service_role;
drop trigger if exists confirm_simulated_tour on public.tour_reservations;
create trigger confirm_simulated_tour before insert on public.tour_reservations
 for each row execute function private.confirm_simulated_tour();

-- Preserve the price checked against the customer's quote in the order,
-- while allocating only the reduced amount to the tour.
do $$
declare f text; original text:='r.total_price,r.total_price,t.title into amount,transfer,v_title';
 replacement text:='coalesce(r.catalogue_price,r.total_price),r.total_price,t.title into amount,transfer,v_title';
begin
 f:=pg_get_functiondef('public.trip_order_prepare(uuid)'::regprocedure);
 if strpos(f,replacement)=0 then
  if strpos(f,original)=0 then raise exception 'unexpected-trip-prepare'; end if;
  execute replace(f,original,replacement);
 end if;
end $$;

-- Notify both parties once, skipping the manual approval request.
do $patch$
declare f text:=pg_get_functiondef('public.tour_reservations_notify()'::regprocedure);
begin
 if strpos(f,'new.catalogue_price')=0 then
  if strpos(f,$old$if tg_op='INSERT' then$old$)=0 then raise exception 'unexpected-tour-notify'; end if;
  execute replace(f,$old$if tg_op='INSERT' then$old$,$new$if new.catalogue_price is not null and new.status='confirmed'
      and (tg_op='INSERT' or old.status is distinct from new.status) then
    perform public.notify(new.user_id,'tour.confirmed','Tour mô phỏng đã tự động xác nhận',
      detail||'Giá niêm yết '||public.vnd(new.catalogue_price)||' · Thanh toán thử '||public.vnd(new.total_price)||' (1/1.000). Mở đơn để kiểm tra trước khi thanh toán.',guest_link,new.id::text);
    perform public.notify_operator(operator,'tour.confirmed','Tour mô phỏng đã tự động xác nhận',
      detail||'Số tiền cần thu '||public.vnd(new.total_price)||'.',partner_link,new.id::text);
  elsif tg_op='INSERT' then$new$);
 end if;
end $patch$;

-- Requested seats already count against capacity. Only migrate orders
-- still awaiting approval, before a QR or a payment has been recorded.
update public.tour_reservations r
 set catalogue_price=r.total_price,total_price=greatest(1,ceil(r.total_price::numeric/1000)::bigint),status='confirmed'
 from public.tour_departures d join public.tours t on t.id=d.tour_id
 join public.tour_operators o on o.id=t.operator_id
 join private.simulated_tour_operators s on s.operator_id=o.id and s.applicant_id=o.applicant_id
 where d.id=r.departure_id and d.status='open' and d.starts_at>clock_timestamp()
 and o.status='approved' and o.suspended_at is null and t.published
 and r.status='requested' and r.payment_status='unpaid' and r.catalogue_price is null
 and not exists(select from public.payment_transactions x where x.reservation_id=r.id and x.amount>0)
 and exists(select from public.trip_order_items i join public.trip_orders tr on tr.id=i.order_id
   where i.kind='tour' and i.ref_id=r.id and tr.state='awaiting_confirmation' and tr.received_amount=0)
 and (select coalesce(sum(k.seats),0) from public.tour_reservations k
   where k.departure_id=d.id and k.status in ('requested','confirmed','completed'))<=d.capacity;
notify pgrst,'reload schema';
commit;
