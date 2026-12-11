-- Published tour content remains discoverable after its last departure.
-- Booking inventory continues to come only from tour_catalog/tour_detail.
begin;
set local lock_timeout='5s';
create function public.tour_directory() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(q)||private.review_summary('tour',q.tour_id::text) order by q.title,q.tour_id),'[]'::jsonb)
  from (
    select t.id as tour_id,t.title,t.destination,t.summary,t.description,t.meeting_point,
      coalesce(t.cover_url,t.gallery[1]) as cover_url,t.highlights[1:3] as highlights,t.transport,
      o.name as operator_name,public.tour_pricing_json(t.id) as pricing,
      exists(select 1 from public.tour_departures d where d.tour_id=t.id and d.status='open' and d.starts_at>now()) as has_departures
    from public.tours t join public.tour_operators o on o.id=t.operator_id
    where t.published and o.status='approved'
  ) q
$$;
revoke all on function public.tour_directory() from public;
grant execute on function public.tour_directory() to anon,authenticated;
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
      and (p_before is null or t.published_at < p_before or (t.published_at = p_before and p_before_id is not null and t.id < p_before_id))
      and (coalesce(btrim(p_search), '') = '' or t.title ilike '%' || btrim(p_search) || '%'
        or t.destination ilike '%' || btrim(p_search) || '%' or o.name ilike '%' || btrim(p_search) || '%')
    order by t.published_at desc, t.id desc
    limit least(greatest(coalesce(p_limit, 10), 1), 30)
  ) q
$$;

notify pgrst,'reload schema';
commit;
