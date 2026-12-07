-- Admin management of tour operators, as for partner hotels: see each
-- operator's owner and team, add or remove people (the owner too), and suspend
-- or restore an approved operator.
--
-- Suspending hides the operator's published tours, so they take no new
-- reservations (every reservation path needs a published tour); requests and
-- bookings already made stay and must still be served. While suspended the
-- operator cannot publish a tour. Restoring republishes the tours the
-- suspension hid, when they are still ready.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

alter table public.tour_operators
  add column suspended_at timestamptz,
  add column suspension_note text check (suspension_note is null or char_length(suspension_note) <= 2000),
  add column suspended_tours uuid[] not null default '{}';

-- Publishing needs every readiness item and an operator that is not suspended;
-- hiding a tour never does.
create or replace function public.guard_tour_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r jsonb; missing text;
begin
  if new.published and not coalesce(old.published, false) then
    if exists (select 1 from public.tour_operators o where o.id = new.operator_id and o.suspended_at is not null) then
      raise exception 'operator-suspended' using errcode = '42501';
    end if;
    r := public.tour_readiness_internal(new.id);
    select string_agg(key, ',') into missing from jsonb_each(r) where value = 'false'::jsonb;
    if missing is not null then raise exception 'tour-incomplete:%', missing using errcode = '22023'; end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_tour_publish() from public, anon, authenticated;

-- Admin: every operator with its team (emails come from auth.users, which the
-- browser cannot read) and how its tours are doing.
create function public.admin_list_tour_operators() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'status') = 'approved' desc, x->>'created_at' desc) from (
    select jsonb_build_object('id', o.id, 'name', o.name, 'contact', o.contact, 'status', o.status, 'created_at', o.created_at,
      'suspended_at', o.suspended_at, 'suspension_note', o.suspension_note,
      'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', u.id, 'email', u.email, 'role', m.role)
          order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, u.email)
        from public.tour_members m join auth.users u on u.id = m.user_id where m.operator_id = o.id), '[]'::jsonb),
      'tours', (select count(*) from public.tours t where t.operator_id = o.id),
      'published', (select count(*) from public.tours t where t.operator_id = o.id and t.published),
      'requests', (select count(*) from public.tour_reservations r join public.tour_departures d on d.id = r.departure_id
        join public.tours t on t.id = d.tour_id where t.operator_id = o.id and r.status = 'requested')) as x
    from public.tour_operators o where o.status <> 'pending' limit 500) s), '[]'::jsonb);
end $$;
revoke all on function public.admin_list_tour_operators() from public, anon;
grant execute on function public.admin_list_tour_operators() to authenticated;

-- Admin: adds someone to an approved operator ('owner' | 'manager' | 'guide'),
-- changes their role, or removes them ('none'). An operator always keeps at
-- least one owner. A removed guide's departures show as needing reassignment.
create function public.admin_set_tour_member(p_operator uuid, p_email text, p_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_email text := lower(btrim(coalesce(p_email, ''))); v_old text;
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('owner', 'manager', 'guide', 'none') then raise exception 'bad-role' using errcode = '22023'; end if;
  if not exists (select 1 from public.tour_operators where id = p_operator and status = 'approved') then
    raise exception 'operator-not-approved' using errcode = 'P0002';
  end if;
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is null then raise exception 'user-not-found' using errcode = 'P0002'; end if;
  select role into v_old from public.tour_members where operator_id = p_operator and user_id = v_user for update;
  if v_old = 'owner' and p_role <> 'owner'
    and not exists (select 1 from public.tour_members where operator_id = p_operator and role = 'owner' and user_id <> v_user) then
    raise exception 'last-owner' using errcode = '23514';
  end if;
  if p_role = 'none' then
    delete from public.tour_members where operator_id = p_operator and user_id = v_user;
    if not found then raise exception 'member-not-found' using errcode = 'P0002'; end if;
  elsif v_old is null then
    insert into public.tour_members (operator_id, user_id, role, display_name) values (p_operator, v_user, p_role, v_email);
  else
    update public.tour_members set role = p_role where operator_id = p_operator and user_id = v_user;
  end if;
  perform public.admin_log('tour.member.' || p_role, 'tour_operators', p_operator::text, jsonb_build_object('email', v_email, 'previous', v_old));
  return v_user;
end $$;
revoke all on function public.admin_set_tour_member(uuid, text, text) from public, anon;
grant execute on function public.admin_set_tour_member(uuid, text, text) to authenticated;

-- Admin: suspends (with a reason the operator sees) or restores an approved operator.
create function public.admin_set_tour_operator_active(p_operator uuid, p_active boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.tour_operators; v_hidden uuid[]; v_tour uuid; v_note text := btrim(coalesce(p_note, ''));
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  if p_active is null then raise exception 'bad-request' using errcode = '22023'; end if;
  select * into v from public.tour_operators where id = p_operator for update;
  if not found then raise exception 'operator-not-found' using errcode = 'P0002'; end if;
  if v.status <> 'approved' then raise exception 'operator-not-approved' using errcode = '22023'; end if;

  if not p_active then
    if char_length(v_note) < 3 then raise exception 'note-required' using errcode = '22023'; end if;
    with hidden as (
      update public.tours set published = false where operator_id = p_operator and published returning id)
    select coalesce(array_agg(id), '{}') into v_hidden from hidden;
    update public.tour_operators set suspended_at = coalesce(suspended_at, now()), suspension_note = left(v_note, 2000),
      suspended_tours = (select coalesce(array_agg(distinct x), '{}') from unnest(suspended_tours || v_hidden) x)
      where id = p_operator;
  else
    if v.suspended_at is null then return; end if;
    update public.tour_operators set suspended_at = null, suspension_note = null, suspended_tours = '{}' where id = p_operator;
    -- Each hidden tour comes back only if it still passes the publish check.
    foreach v_tour in array v.suspended_tours loop
      begin
        update public.tours set published = true where id = v_tour and operator_id = p_operator and not published;
      exception when others then null;
      end;
    end loop;
  end if;

  perform public.admin_log(case when p_active then 'tour_operator.restored' else 'tour_operator.suspended' end,
    'tour_operators', p_operator::text, jsonb_build_object('note', v_note, 'tours_hidden', coalesce(array_length(v_hidden, 1), 0)));
  perform public.notify(m.user_id, case when p_active then 'operator.restored' else 'operator.suspended' end,
    case when p_active then 'Đơn vị tour đã được mở lại' else 'Đơn vị tour bị tạm khoá' end,
    case when p_active then v.name || ' đã hoạt động trở lại. Các tour bị ẩn khi khoá đã được công bố lại nếu vẫn đủ thông tin.'
      else v.name || ' tạm ngừng nhận khách mới; các tour đã bị ẩn. Các đơn đã có vẫn cần được phục vụ. Lý do: ' || v_note end,
    '/partner/tours', p_operator::text)
  from public.tour_members m where m.operator_id = p_operator and m.role in ('owner', 'manager');
end $$;
revoke all on function public.admin_set_tour_operator_active(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_tour_operator_active(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
commit;
