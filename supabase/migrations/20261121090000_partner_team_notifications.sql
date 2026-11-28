-- Partner teams learn about their work without having to open the portal:
--   * a member added to (or removed from) a property or tour operator is told,
--     with a link to the portal they now have (or no longer have);
--   * a guide is told when a departure is assigned to them or taken away;
--   * every morning, guides get tomorrow's groups, property teams tomorrow's
--     arrivals, and operators the departures tomorrow that still have no guide.
-- Owners are not covered by the membership triggers: they get their role from
-- an approved application, which already sends its own notification.

-- Membership of a property (staff only).
create or replace function public.property_managers_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if tg_op = 'INSERT' and new.role = 'staff' then
    select name into v_name from public.properties where id = new.property_id;
    perform public.notify(new.user_id, 'team.added', 'Bạn được thêm làm nhân viên: ' || coalesce(v_name, 'cơ sở lưu trú'),
      'Bạn có thể xem đơn, xác nhận, nhận và trả phòng cho cơ sở này trong cổng đối tác.',
      '/partner?property=' || new.property_id, new.property_id::text);
  elsif tg_op = 'DELETE' and old.role = 'staff' then
    select name into v_name from public.properties where id = old.property_id;
    perform public.notify(old.user_id, 'team.removed', 'Bạn không còn là nhân viên của ' || coalesce(v_name, 'cơ sở lưu trú'),
      'Quyền truy cập cổng đối tác của cơ sở này đã được gỡ. Liên hệ chủ cơ sở nếu đây là nhầm lẫn.', '/account', old.property_id::text);
  end if;
  return null;
end $$;
revoke all on function public.property_managers_notify() from public, anon, authenticated;
drop trigger if exists property_managers_notify on public.property_managers;
create trigger property_managers_notify after insert or delete on public.property_managers
  for each row execute function public.property_managers_notify();

-- Membership of a tour operator (managers and guides).
create or replace function public.tour_members_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text; v_role text; v_user uuid; v_operator uuid;
begin
  if tg_op = 'INSERT' then v_role := new.role; v_user := new.user_id; v_operator := new.operator_id;
  else v_role := old.role; v_user := old.user_id; v_operator := old.operator_id; end if;
  if v_role not in ('manager', 'guide') then return null; end if;
  select name into v_name from public.tour_operators where id = v_operator;
  if tg_op = 'INSERT' then
    perform public.notify(v_user, 'team.added',
      case v_role when 'guide' then 'Bạn là hướng dẫn viên của ' else 'Bạn là quản lý tour của ' end || coalesce(v_name, 'đơn vị tour'),
      case v_role when 'guide' then 'Các đoàn được phân công cho bạn sẽ hiện trong Lịch hướng dẫn, kèm tên khách, số người và điểm hẹn.'
        else 'Bạn có thể tạo tour, mở lịch khởi hành và xác nhận đơn giữ chỗ cho đơn vị này.' end,
      case v_role when 'guide' then '/partner/tours?view=guide' else '/partner/tours?operator=' || v_operator end, v_operator::text);
  else
    perform public.notify(v_user, 'team.removed', 'Bạn không còn trong nhân sự của ' || coalesce(v_name, 'đơn vị tour'),
      'Quyền truy cập cổng tour của đơn vị này đã được gỡ. Liên hệ chủ đơn vị nếu đây là nhầm lẫn.', '/account', v_operator::text);
  end if;
  return null;
end $$;
revoke all on function public.tour_members_notify() from public, anon, authenticated;
drop trigger if exists tour_members_notify on public.tour_members;
create trigger tour_members_notify after insert or delete on public.tour_members
  for each row execute function public.tour_members_notify();

-- A departure's guide changes (only for departures that have not started).
create or replace function public.tour_departures_guide_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_meeting text; v_when text;
begin
  if new.starts_at <= now() then return null; end if;
  if tg_op = 'UPDATE' and new.guide_id is not distinct from old.guide_id then return null; end if;
  select title, meeting_point into v_title, v_meeting from public.tours where id = new.tour_id;
  v_when := to_char(new.starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY');
  if new.guide_id is not null then
    perform public.notify(new.guide_id, 'guide.assigned', 'Bạn được phân công dẫn đoàn: ' || coalesce(v_title, 'tour'),
      v_when || ' tại ' || coalesce(v_meeting, 'điểm hẹn của tour') || '.', '/partner/tours?view=guide', new.id::text);
  end if;
  if tg_op = 'UPDATE' and old.guide_id is not null then
    perform public.notify(old.guide_id, 'guide.unassigned', 'Bạn không còn dẫn đoàn: ' || coalesce(v_title, 'tour'),
      'Chuyến ' || v_when || ' đã được giao cho người khác hoặc chưa phân công.', '/partner/tours?view=guide', new.id::text);
  end if;
  return null;
end $$;
revoke all on function public.tour_departures_guide_notify() from public, anon, authenticated;
drop trigger if exists tour_departures_guide_notify on public.tour_departures;
create trigger tour_departures_guide_notify after insert or update of guide_id on public.tour_departures
  for each row execute function public.tour_departures_guide_notify();

-- Morning briefings for partner teams, once per departure / property / day.
create or replace function public.send_team_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare v_tomorrow date := (now() at time zone 'Asia/Ho_Chi_Minh')::date + 1; r record;
begin
  -- Guides: tomorrow's groups with their confirmed headcount.
  for r in
    select d.id, d.guide_id, d.starts_at, t.title, t.meeting_point,
      coalesce((select sum(x.seats) from public.tour_reservations x where x.departure_id = d.id and x.status = 'confirmed'), 0) as guests
    from public.tour_departures d join public.tours t on t.id = d.tour_id
    where d.guide_id is not null and (d.starts_at at time zone 'Asia/Ho_Chi_Minh')::date = v_tomorrow
      and not exists (select 1 from public.notifications n where n.kind = 'reminder.guide' and n.ref = d.id::text and n.user_id = d.guide_id)
  loop
    perform public.notify(r.guide_id, 'reminder.guide', 'Ngày mai dẫn đoàn: ' || r.title,
      to_char(r.starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') || ' tại ' || r.meeting_point || ' · ' || r.guests || ' khách đã xác nhận.',
      '/partner/tours?view=guide', r.id::text);
  end loop;

  -- Operators: departures tomorrow with guests but no guide.
  for r in
    select d.id, t.operator_id, t.title, d.starts_at
    from public.tour_departures d join public.tours t on t.id = d.tour_id
    where d.guide_id is null and (d.starts_at at time zone 'Asia/Ho_Chi_Minh')::date = v_tomorrow
      and exists (select 1 from public.tour_reservations x where x.departure_id = d.id and x.status = 'confirmed')
      and not exists (select 1 from public.notifications n where n.kind = 'reminder.unassigned' and n.ref = d.id::text)
  loop
    perform public.notify_operator(r.operator_id, 'reminder.unassigned', 'Chuyến ngày mai chưa có hướng dẫn viên',
      r.title || ' · ' || to_char(r.starts_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM') || '. Phân công trong mục Tour → lịch khởi hành.',
      '/partner/tours?operator=' || r.operator_id, r.id::text);
  end loop;

  -- Property teams: tomorrow's arrivals, one summary per property.
  for r in
    select b.hotel_place_id, count(*) as arrivals, sum(b.guests) as guests,
      string_agg(b.guest_name || ' (' || b.room_name || ')', ', ' order by b.guest_name) as names
    from public.bookings b
    where b.check_in = v_tomorrow and b.payment_status = 'paid' and b.fulfillment_status in ('awaiting', 'confirmed')
    group by b.hotel_place_id
    having not exists (select 1 from public.notifications n where n.kind = 'reminder.arrivals' and n.ref = b.hotel_place_id || ':' || v_tomorrow)
  loop
    perform public.notify_property(r.hotel_place_id, 'reminder.arrivals',
      'Ngày mai có ' || r.arrivals || ' lượt nhận phòng · ' || r.guests || ' khách', left(r.names, 900),
      r.hotel_place_id || ':' || v_tomorrow);
  end loop;
end $$;
revoke all on function public.send_team_reminders() from public, anon, authenticated;

do $$ begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('ft-team-reminders', '5 1 * * *', 'select public.send_team_reminders()');  -- 08:05 in Vietnam
  end if;
end $$;

-- A guide may lead for more than one operator: each group says whose it is
-- and the office number to call. Guests' phones stay out, as before.
create or replace function public.tour_guide_manifest() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(q),'[]'::jsonb) from (
    select d.id,d.starts_at,d.ends_at,t.title,t.meeting_point,o.name as operator_name,o.phone as operator_phone,
      coalesce((select jsonb_agg(jsonb_build_object('name',b.guest_name,'seats',b.seats)) from public.tour_reservations b
        where b.departure_id=d.id and b.status='confirmed'),'[]'::jsonb) as guests
    from public.tour_departures d join public.tours t on t.id=d.tour_id
    join public.tour_members m on m.operator_id=t.operator_id and m.user_id=d.guide_id and m.role='guide'
    join public.tour_operators o on o.id=t.operator_id
    where d.guide_id=auth.uid() and o.status='approved' and d.ends_at>=now() order by d.starts_at
  ) q
$$;
revoke all on function public.tour_guide_manifest() from public, anon;
grant execute on function public.tour_guide_manifest() to authenticated;

notify pgrst, 'reload schema';
