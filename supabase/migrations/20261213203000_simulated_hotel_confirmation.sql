begin;
set local lock_timeout='5s';

-- Match both the fixture place and its original owner, including the
-- additional properties in scripts/seed-planner-coverage.sql.
create table if not exists private.simulated_hotels (
 hotel_place_id text primary key, owner_id uuid not null
);
revoke all on private.simulated_hotels from public,anon,authenticated,service_role;
insert into private.simulated_hotels values
 ('ft-demo-bienxanh','d0000000-0000-4000-8000-000000000001'),
 ('ft-demo-buonmathuot-1','d1000000-0000-4000-8000-000000001059'),
 ('ft-demo-buonmathuot-2','d1000000-0000-4000-8000-000000001065'),
 ('ft-demo-buonmathuot-garden','d1000000-0000-4000-8000-000000001059'),
 ('ft-demo-cantho-1','d1000000-0000-4000-8000-000000000267'),
 ('ft-demo-cantho-2','d1000000-0000-4000-8000-000000000273'),
 ('ft-demo-cantho-3','d1000000-0000-4000-8000-000000000279'),
 ('ft-demo-cantho-garden','d1000000-0000-4000-8000-000000000267'),
 ('ft-demo-chaudoc-1','d1000000-0000-4000-8000-000000001099'),
 ('ft-demo-chaudoc-2','d1000000-0000-4000-8000-000000001105'),
 ('ft-demo-chaudoc-garden','d1000000-0000-4000-8000-000000001099'),
 ('ft-demo-condao-1','d1000000-0000-4000-8000-000000001119'),
 ('ft-demo-condao-2','d1000000-0000-4000-8000-000000001125'),
 ('ft-demo-condao-garden','d1000000-0000-4000-8000-000000001119'),
 ('ft-demo-dalat-1','d1000000-0000-4000-8000-000000000117'),
 ('ft-demo-dalat-2','d1000000-0000-4000-8000-000000000123'),
 ('ft-demo-dalat-3','d1000000-0000-4000-8000-000000000129'),
 ('ft-demo-dalat-garden','d1000000-0000-4000-8000-000000000117'),
 ('ft-demo-danang-1','d1000000-0000-4000-8000-000000000061'),
 ('ft-demo-danang-2','d1000000-0000-4000-8000-000000000067'),
 ('ft-demo-danang-3','d1000000-0000-4000-8000-000000000073'),
 ('ft-demo-danang-garden','d1000000-0000-4000-8000-000000000061'),
 ('ft-demo-hagiang-1','d1000000-0000-4000-8000-000000000979'),
 ('ft-demo-hagiang-2','d1000000-0000-4000-8000-000000000985'),
 ('ft-demo-hagiang-garden','d1000000-0000-4000-8000-000000000979'),
 ('ft-demo-haiphong-1','d1000000-0000-4000-8000-000000000959'),
 ('ft-demo-haiphong-2','d1000000-0000-4000-8000-000000000965'),
 ('ft-demo-haiphong-garden','d1000000-0000-4000-8000-000000000959'),
 ('ft-demo-halong-1','d1000000-0000-4000-8000-000000000939'),
 ('ft-demo-halong-2','d1000000-0000-4000-8000-000000000945'),
 ('ft-demo-halong-garden','d1000000-0000-4000-8000-000000000939'),
 ('ft-demo-hanoi-1','d1000000-0000-4000-8000-000000000001'),
 ('ft-demo-hanoi-2','d1000000-0000-4000-8000-000000000007'),
 ('ft-demo-hanoi-3','d1000000-0000-4000-8000-000000000013'),
 ('ft-demo-hanoi-garden','d1000000-0000-4000-8000-000000000001'),
 ('ft-demo-hcmc-1','d1000000-0000-4000-8000-000000000087'),
 ('ft-demo-hcmc-2','d1000000-0000-4000-8000-000000000093'),
 ('ft-demo-hcmc-3','d1000000-0000-4000-8000-000000000099'),
 ('ft-demo-hcmc-garden','d1000000-0000-4000-8000-000000000087'),
 ('ft-demo-hoian-1','d1000000-0000-4000-8000-000000000031'),
 ('ft-demo-hoian-2','d1000000-0000-4000-8000-000000000037'),
 ('ft-demo-hoian-3','d1000000-0000-4000-8000-000000000043'),
 ('ft-demo-hoian-garden','d1000000-0000-4000-8000-000000000031'),
 ('ft-demo-hue-1','d1000000-0000-4000-8000-000000000147'),
 ('ft-demo-hue-2','d1000000-0000-4000-8000-000000000153'),
 ('ft-demo-hue-3','d1000000-0000-4000-8000-000000000159'),
 ('ft-demo-hue-garden','d1000000-0000-4000-8000-000000000147'),
 ('ft-demo-nhatrang-1','d1000000-0000-4000-8000-000000000207'),
 ('ft-demo-nhatrang-2','d1000000-0000-4000-8000-000000000213'),
 ('ft-demo-nhatrang-3','d1000000-0000-4000-8000-000000000219'),
 ('ft-demo-nhatrang-garden','d1000000-0000-4000-8000-000000000207'),
 ('ft-demo-ninhbinh-1','d1000000-0000-4000-8000-000000000237'),
 ('ft-demo-ninhbinh-2','d1000000-0000-4000-8000-000000000243'),
 ('ft-demo-ninhbinh-3','d1000000-0000-4000-8000-000000000249'),
 ('ft-demo-ninhbinh-garden','d1000000-0000-4000-8000-000000000237'),
 ('ft-demo-phanthiet-1','d1000000-0000-4000-8000-000000000327'),
 ('ft-demo-phanthiet-2','d1000000-0000-4000-8000-000000000333'),
 ('ft-demo-phanthiet-3','d1000000-0000-4000-8000-000000000339'),
 ('ft-demo-phanthiet-garden','d1000000-0000-4000-8000-000000000327'),
 ('ft-demo-phuquoc-1','d1000000-0000-4000-8000-000000000177'),
 ('ft-demo-phuquoc-2','d1000000-0000-4000-8000-000000000183'),
 ('ft-demo-phuquoc-3','d1000000-0000-4000-8000-000000000189'),
 ('ft-demo-phuquoc-garden','d1000000-0000-4000-8000-000000000177'),
 ('ft-demo-phuyen-1','d1000000-0000-4000-8000-000000001039'),
 ('ft-demo-phuyen-2','d1000000-0000-4000-8000-000000001045'),
 ('ft-demo-phuyen-garden','d1000000-0000-4000-8000-000000001039'),
 ('ft-demo-quangbinh-1','d1000000-0000-4000-8000-000000000999'),
 ('ft-demo-quangbinh-2','d1000000-0000-4000-8000-000000001005'),
 ('ft-demo-quangbinh-garden','d1000000-0000-4000-8000-000000000999'),
 ('ft-demo-quynhon-1','d1000000-0000-4000-8000-000000001019'),
 ('ft-demo-quynhon-2','d1000000-0000-4000-8000-000000001025'),
 ('ft-demo-quynhon-garden','d1000000-0000-4000-8000-000000001019'),
 ('ft-demo-sapa-1','d1000000-0000-4000-8000-000000000297'),
 ('ft-demo-sapa-2','d1000000-0000-4000-8000-000000000303'),
 ('ft-demo-sapa-3','d1000000-0000-4000-8000-000000000309'),
 ('ft-demo-sapa-garden','d1000000-0000-4000-8000-000000000297'),
 ('ft-demo-vungtau-1','d1000000-0000-4000-8000-000000001079'),
 ('ft-demo-vungtau-2','d1000000-0000-4000-8000-000000001085'),
 ('ft-demo-vungtau-garden','d1000000-0000-4000-8000-000000001079')
on conflict do nothing;

-- zz_inventory_booking has already locked and checked new holds. On payment
-- and backfill, count every other hold against each night's calendar.
create or replace function private.confirm_simulated_hotel() returns trigger
language plpgsql security definer set search_path='' as $$
declare room public.room_inventory;
begin
 if new.fulfillment_status <> 'awaiting' or new.check_in < (now() at time zone 'Asia/Ho_Chi_Minh')::date
    or not (new.payment_status='paid' or (new.payment_method='at_property' and new.payment_status='pending'))
    or new.refund_status is distinct from 'none' then return new; end if;
 if tg_op='UPDATE' and (old.fulfillment_status<>'awaiting' or old.payment_status not in ('pending','paid')) then return new; end if;
 select r.* into room from private.simulated_hotels s
 join public.properties p on p.hotel_place_id=s.hotel_place_id
 join public.property_managers m on m.property_id=p.id and m.role='owner' and m.user_id=s.owner_id
 join public.room_inventory r on r.property_id=p.id and r.id::text=new.room_key
 where s.hotel_place_id=new.hotel_place_id and p.active and p.inventory_enabled and r.active
 and new.guests between 1 and r.capacity and new.check_out-new.check_in between 1 and 30
 for update of r;
 if not found then return new; end if;
 if tg_op='UPDATE' and exists (
   select from generate_series(0,new.check_out-new.check_in-1) as nights(n)
   left join public.room_calendar c on c.room_id=room.id and c.stay_date=new.check_in+n
   where public.room_reserved(room.id,new.check_in+n,new.id)>=coalesce(c.quantity,room.quantity)
 ) then return new; end if;
 new.fulfillment_status:='confirmed';
 new.fulfillment_updated_at:=now();
 return new;
end $$;
revoke all on function private.confirm_simulated_hotel() from public,anon,authenticated,service_role;
drop trigger if exists zzz_confirm_simulated_hotel on public.bookings;
create trigger zzz_confirm_simulated_hotel before insert or update of payment_status on public.bookings
 for each row execute function private.confirm_simulated_hotel();

-- Keep cancellation, expiry, manual approval and refund notifications intact.
do $patch$
declare f text:=pg_get_functiondef('public.bookings_notify()'::regprocedure);
 marker text:=$m$if new.payment_status = 'paid' and old.payment_status = 'pending' then$m$;
begin
 if strpos(f,'Đặt phòng đã tự động xác nhận')=0 then
  if strpos(f,marker)=0 then raise exception 'unexpected-booking-notify'; end if;
  execute replace(f,marker,$n$if new.fulfillment_status='confirmed' and old.fulfillment_status='awaiting'
     and (new.payment_status='paid' or new.payment_method='at_property')
     and exists(select from private.simulated_hotels where hotel_place_id=new.hotel_place_id) then
    perform public.notify_property(new.hotel_place_id,'booking.new','Đặt phòng đã tự động xác nhận',
      new.guest_name||' · '||new.room_name||' · '||v_when||' · '||case when new.payment_method='at_property' then 'Thu khi nhận phòng ' else 'Đã thanh toán ' end||public.vnd(coalesce(new.transfer_total,new.total_price)),new.id::text);
    if old.payment_status='pending' and new.payment_status='paid' then
      perform public.notify(new.user_id,'booking.paid',case when new.payment_txn_ref='DEMO' then 'Thanh toán thử, không thu tiền thật' else 'Đã nhận thanh toán đặt phòng' end,
        new.hotel_name||' · '||v_when||' · '||public.vnd(coalesce(new.transfer_total,new.total_price)), '/bookings',new.id::text);
    end if;
  elsif new.payment_status = 'paid' and old.payment_status = 'pending' then$n$);
 end if;
 f:=pg_get_functiondef('public.bookings_notify_at_property()'::regprocedure);
 marker:=$m$if new.payment_method = 'at_property' then$m$;
 if strpos(f,'Đặt phòng đã tự động xác nhận')=0 then
  if strpos(f,marker)=0 then raise exception 'unexpected-at-property-notify'; end if;
  execute replace(f,marker,$n$if new.payment_method='at_property' and new.fulfillment_status='confirmed' then
    perform public.notify(new.user_id,'booking.confirmed','Đặt phòng đã tự động xác nhận',
      new.hotel_name||' · '||new.room_name||' · '||v_when||' · Thanh toán '||public.vnd(new.total_price)||' khi nhận phòng.', '/bookings',new.id::text);
    perform public.notify_property(new.hotel_place_id,'booking.new','Đặt phòng đã tự động xác nhận',
      new.guest_name||' · '||new.room_name||' · '||v_when||' · Thu '||public.vnd(new.total_price)||' khi nhận phòng',new.id::text);
  elsif new.payment_method = 'at_property' then$n$);
 end if;
end $patch$;

-- Reuse the same checks for upcoming, already paid or pay-on-arrival stays.
update public.bookings b set payment_status=b.payment_status
 from private.simulated_hotels s where b.hotel_place_id=s.hotel_place_id
 and b.fulfillment_status='awaiting' and b.check_in >= (now() at time zone 'Asia/Ho_Chi_Minh')::date
 and (b.payment_status='paid' or (b.payment_status='pending' and b.payment_method='at_property'));
commit;
