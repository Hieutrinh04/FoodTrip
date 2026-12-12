-- Offers from partners: a stay or a tour operator announces something for
-- guests — free entry, a discount, a combo — valid between two dates.
--
-- An offer is information, not a price: it never changes what a booking
-- costs or what is paid. The page says it applies as the partner confirms.
-- Who may write: the owner of a stay; the owner or manager of a tour operator.
-- Their staff and guides read their own offers. The public reads active,
-- current offers only through active_offers(), with the partner's public name.
-- An administrator can hide an offer; the partner cannot undo that.
begin;

create table public.partner_offers (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties (id) on delete cascade,
  operator_id uuid references public.tour_operators (id) on delete cascade,
  tour_id uuid references public.tours (id) on delete set null,
  city_id text not null check (city_id ~ '^[a-z]{2,20}$'),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  details text not null check (char_length(btrim(details)) between 10 and 1000),
  offer_type text not null check (offer_type in ('free', 'discount', 'combo')),
  terms_note text check (terms_note is null or char_length(terms_note) <= 200),
  valid_from date not null default ((now() at time zone 'Asia/Ho_Chi_Minh')::date),
  valid_until date not null,
  status text not null default 'active' check (status in ('active', 'paused')),
  admin_hidden boolean not null default false,
  hidden_note text check (hidden_note is null or char_length(hidden_note) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((property_id is null) <> (operator_id is null)),
  check (tour_id is null or operator_id is not null),
  check (valid_until >= valid_from),
  check (valid_until <= valid_from + 366)
);
create index partner_offers_property_idx on public.partner_offers (property_id);
create index partner_offers_operator_idx on public.partner_offers (operator_id);
create index partner_offers_current_idx on public.partner_offers (city_id, valid_until) where status = 'active' and not admin_hidden;
alter table public.partner_offers enable row level security;

-- Whether the caller may write offers for this stay (owner) or operator (owner or manager).
create function public.can_manage_offer(p_property uuid, p_operator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_property is not null and exists (select 1 from public.property_managers pm
            where pm.property_id = p_property and pm.user_id = (select auth.uid()) and pm.role = 'owner'))
      or (p_operator is not null and exists (select 1 from public.tour_members tm
            where tm.operator_id = p_operator and tm.user_id = (select auth.uid()) and tm.role in ('owner', 'manager')))
$$;
-- Whether the caller works there at all (staff and guides read their offers).
create function public.can_view_offer(p_property uuid, p_operator uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (p_property is not null and exists (select 1 from public.property_managers pm
            where pm.property_id = p_property and pm.user_id = (select auth.uid())))
      or (p_operator is not null and exists (select 1 from public.tour_members tm
            where tm.operator_id = p_operator and tm.user_id = (select auth.uid())))
$$;
revoke all on function public.can_manage_offer(uuid, uuid) from public;
revoke all on function public.can_view_offer(uuid, uuid) from public;
grant execute on function public.can_manage_offer(uuid, uuid) to authenticated;
grant execute on function public.can_view_offer(uuid, uuid) to authenticated;

revoke all on public.partner_offers from anon;
grant select, insert, update, delete on public.partner_offers to authenticated;

create policy partner_offers_team_select on public.partner_offers for select to authenticated
  using ((select public.can_view_offer(property_id, operator_id)) or (select public.is_admin()));
create policy partner_offers_partner_insert on public.partner_offers for insert to authenticated
  with check ((select public.can_manage_offer(property_id, operator_id)) and not admin_hidden and hidden_note is null);
create policy partner_offers_partner_update on public.partner_offers for update to authenticated
  using ((select public.can_manage_offer(property_id, operator_id)))
  with check ((select public.can_manage_offer(property_id, operator_id)));
create policy partner_offers_partner_delete on public.partner_offers for delete to authenticated
  using ((select public.can_manage_offer(property_id, operator_id)));
create policy partner_offers_admin_update on public.partner_offers for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy partner_offers_admin_delete on public.partner_offers for delete to authenticated
  using ((select public.is_admin()));

create function public.partner_offers_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.tour_id is not null and not exists (select 1 from public.tours t where t.id = new.tour_id and t.operator_id = new.operator_id) then
    raise exception 'tour-not-yours' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    -- The offer stays with its partner; moderation fields are the admin's.
    new.property_id := old.property_id;
    new.operator_id := old.operator_id;
    new.created_by := old.created_by;
    if not (select public.is_admin()) then
      new.admin_hidden := old.admin_hidden;
      new.hidden_note := old.hidden_note;
    end if;
  end if;
  return new;
end $$;
create trigger partner_offers_guard before insert or update on public.partner_offers
  for each row execute function public.partner_offers_guard();

-- What the public sees: active, unhidden offers valid today (Vietnam), of
-- partners still trading, with their public name and where to book.
create function public.active_offers(p_city text default null, p_hotel text default null, p_tour uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(q) order by q.valid_until, q.title), '[]'::jsonb) from (
    select o.id, o.city_id, o.title, o.details, o.offer_type, o.terms_note, o.valid_from, o.valid_until,
      case when o.property_id is not null then 'stay' else 'tour' end as kind,
      coalesce(p.name, op.name) as partner_name, p.hotel_place_id, o.tour_id, t.title as tour_title
    from public.partner_offers o
    left join public.properties p on p.id = o.property_id
    left join public.tour_operators op on op.id = o.operator_id
    left join public.tours t on t.id = o.tour_id
    where o.status = 'active' and not o.admin_hidden
      and (now() at time zone 'Asia/Ho_Chi_Minh')::date between o.valid_from and o.valid_until
      and (o.property_id is null or p.active)
      and (o.operator_id is null or op.status = 'approved')
      and (p_city is null or o.city_id = p_city)
      and (p_hotel is null or p.hotel_place_id = p_hotel)
      and (p_tour is null or o.tour_id = p_tour)
    limit 300
  ) q
$$;
revoke all on function public.active_offers(text, text, uuid) from public;
grant execute on function public.active_offers(text, text, uuid) to anon, authenticated;

-- Administrators: every offer, newest first.
create function public.admin_list_offers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'admins-only' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.created_at desc) from (
    select o.*, coalesce(p.name, op.name) as partner_name
    from public.partner_offers o
    left join public.properties p on p.id = o.property_id
    left join public.tour_operators op on op.id = o.operator_id
    order by o.created_at desc limit 300) q), '[]'::jsonb);
end $$;
revoke all on function public.admin_list_offers() from public, anon;
grant execute on function public.admin_list_offers() to authenticated;

notify pgrst, 'reload schema';
commit;
