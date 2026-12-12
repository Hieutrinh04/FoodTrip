-- Published tours appear in the community feed, at the moment they were
-- published, next to travellers' posts and food videos. A tour hidden again
-- (or whose operator is no longer approved, or with no departure ahead)
-- drops out of the feed.

alter table public.tours add column if not exists published_at timestamptz;
update public.tours set published_at = created_at where published and published_at is null;

-- Stamp the first publication (and a re-publication after hiding).
create or replace function public.tours_stamp_published() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.published and not coalesce(old.published, false) then new.published_at := now(); end if;
  return new;
end $$;
revoke all on function public.tours_stamp_published() from public, anon, authenticated;
drop trigger if exists tours_stamp_published on public.tours;
create trigger tours_stamp_published before update of published on public.tours
  for each row execute function public.tours_stamp_published();

-- One page of the feed's tour entries, newest first, strictly older than the
-- (p_before, p_before_id) cursor the feed passes. p_search matches the title,
-- destination or operator, accent-sensitive like the post search.
create or replace function public.community_tour_feed(p_before timestamptz default null, p_before_id uuid default null,
    p_limit int default 10, p_search text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q order by q.created_at desc, q.id desc), '[]'::jsonb) from (
    select t.id, t.published_at as created_at, t.title, t.destination, t.summary,
      coalesce(t.cover_url, t.gallery[1]) as cover_url, t.gallery[1:4] as gallery, t.highlights[1:3] as highlights,
      o.name as operator_name, o.operator_type, public.tour_pricing_json(t.id) as pricing,
      (select min(d.price) from public.tour_departures d where d.tour_id = t.id and d.status = 'open' and d.starts_at > now()) as from_price,
      (select jsonb_build_object('starts_at', d.starts_at, 'ends_at', d.ends_at) from public.tour_departures d
        where d.tour_id = t.id and d.status = 'open' and d.starts_at > now() order by d.starts_at limit 1) as next_departure,
      (select count(*) from public.tour_departures d where d.tour_id = t.id and d.status = 'open' and d.starts_at > now()) as departures
    from public.tours t join public.tour_operators o on o.id = t.operator_id
    where t.published and o.status = 'approved' and t.published_at is not null
      and exists (select 1 from public.tour_departures d where d.tour_id = t.id and d.status = 'open' and d.starts_at > now())
      and (p_before is null or t.published_at < p_before or (t.published_at = p_before and p_before_id is not null and t.id < p_before_id))
      and (coalesce(btrim(p_search), '') = '' or t.title ilike '%' || btrim(p_search) || '%'
        or t.destination ilike '%' || btrim(p_search) || '%' or o.name ilike '%' || btrim(p_search) || '%')
    order by t.published_at desc, t.id desc
    limit least(greatest(coalesce(p_limit, 10), 1), 30)
  ) q
$$;
revoke all on function public.community_tour_feed(timestamptz, uuid, int, text) from public;
grant execute on function public.community_tour_feed(timestamptz, uuid, int, text) to anon, authenticated;

notify pgrst, 'reload schema';
