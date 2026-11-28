-- Reports of content that breaks the community rules.
--
-- A signed-in user flags a community post, a comment, a video review or a
-- place review. Reports go only through report_content(), which checks that
-- the target exists, that it is not the reporter's own content, and limits
-- each account to 20 reports a day. One account reports a given item once.
--
-- An administrator resolves every open report on one item at a time, either
-- dismissing them or removing the content (deleting a post, comment or video;
-- hiding a place review). Both outcomes are written to admin_audit.

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('community_post', 'community_comment', 'video_review', 'place_review')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'offensive', 'false_info', 'privacy', 'other')),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'removed', 'dismissed')),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter, target_kind, target_id)
);

create index if not exists content_reports_open_idx on public.content_reports (target_kind, target_id) where status = 'open';
create index if not exists content_reports_reporter_day_idx on public.content_reports (reporter, created_at);

alter table public.content_reports enable row level security;

-- Reporters may see their own reports; administrators see all. Nobody writes
-- through the table API: the functions below are the only way in.
drop policy if exists content_reports_select on public.content_reports;
create policy content_reports_select on public.content_reports for select to authenticated
  using (reporter = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.content_reports from anon, authenticated;
grant select on public.content_reports to authenticated;

-- Whether a reportable item exists (a hidden place review no longer counts).
create or replace function private.content_exists(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select case p_kind
    when 'community_post' then exists (select 1 from public.community_posts where id = p_id)
    when 'community_comment' then exists (select 1 from public.community_comments where id = p_id)
    when 'video_review' then exists (select 1 from public.video_reviews where id = p_id)
    when 'place_review' then exists (select 1 from public.place_reviews where id = p_id and not hidden)
    else false
  end
$$;
revoke all on function private.content_exists(text, uuid) from public, anon, authenticated;

-- Who wrote a reportable item; null for older video reviews saved without an owner.
create or replace function private.content_owner(p_kind text, p_id uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select case p_kind
    when 'community_post' then (select user_id from public.community_posts where id = p_id)
    when 'community_comment' then (select user_id from public.community_comments where id = p_id)
    when 'video_review' then (select user_id from public.video_reviews where id = p_id)
    when 'place_review' then (select user_id from public.place_reviews where id = p_id)
  end
$$;
revoke all on function private.content_owner(text, uuid) from public, anon, authenticated;

-- Returns 'ok', 'duplicate', 'own', 'not_found', 'limit' or 'invalid'.
create or replace function public.report_content(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_kind not in ('community_post', 'community_comment', 'video_review', 'place_review')
     or p_reason not in ('spam', 'offensive', 'false_info', 'privacy', 'other') or p_id is null then
    return 'invalid';
  end if;
  if not private.content_exists(p_kind, p_id) then
    return 'not_found';
  end if;
  v_owner := private.content_owner(p_kind, p_id);
  if v_owner is not distinct from v_user then
    return 'own';
  end if;
  if (select count(*) from public.content_reports where reporter = v_user and created_at > now() - interval '1 day') >= 20 then
    return 'limit';
  end if;
  insert into public.content_reports (reporter, target_kind, target_id, reason, note)
  values (v_user, p_kind, p_id, p_reason, left(nullif(btrim(coalesce(p_note, '')), ''), 500))
  on conflict (reporter, target_kind, target_id) do nothing;
  return case when found then 'ok' else 'duplicate' end;
end;
$$;
revoke all on function public.report_content(text, uuid, text, text) from public, anon;
grant execute on function public.report_content(text, uuid, text, text) to authenticated;

-- Open reports grouped by item, with a short preview of what was reported.
create or replace function public.admin_open_reports()
returns table (target_kind text, target_id uuid, reports bigint, reasons text[], notes text[],
               first_at timestamptz, last_at timestamptz, preview text, author text, link text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
  select r.target_kind, r.target_id, count(*), array_agg(distinct r.reason), array_remove(array_agg(r.note), null),
         min(r.created_at), max(r.created_at),
         case r.target_kind
           when 'community_post' then (select left(p.place_name || ': ' || p.body, 300) from public.community_posts p where p.id = r.target_id)
           when 'community_comment' then (select left(c.body, 300) from public.community_comments c where c.id = r.target_id)
           when 'video_review' then (select left(coalesce(v.place_name, '') || ' · ' || v.video_url, 300) from public.video_reviews v where v.id = r.target_id)
           when 'place_review' then (select left(coalesce(pr.comment, '') || ' (' || pr.rating || '★)', 300) from public.place_reviews pr where pr.id = r.target_id)
         end,
         case r.target_kind
           when 'community_post' then (select p.author_name from public.community_posts p where p.id = r.target_id)
           when 'community_comment' then (select c.author_name from public.community_comments c where c.id = r.target_id)
           when 'place_review' then (select pr.author_name from public.place_reviews pr where pr.id = r.target_id)
           else null
         end,
         case r.target_kind
           when 'community_post' then '/community/' || r.target_id
           when 'community_comment' then (select '/community/' || c.post_id || '#discussion' from public.community_comments c where c.id = r.target_id)
           when 'video_review' then '/community/video/' || r.target_id
           when 'place_review' then (select '/place/' || pr.place_id from public.place_reviews pr where pr.id = r.target_id)
         end
  from public.content_reports r
  where r.status = 'open'
  group by r.target_kind, r.target_id
  order by count(*) desc, max(r.created_at) desc;
end;
$$;
revoke all on function public.admin_open_reports() from public, anon;
grant execute on function public.admin_open_reports() to authenticated;

-- p_action: 'dismiss' keeps the content; 'remove' deletes it (a place review is
-- hidden instead, so its author still sees why). Returns the photo paths of a
-- removed post so the caller can delete them from Storage.
create or replace function public.admin_resolve_report(p_kind text, p_id uuid, p_action text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_photos text[] := '{}';
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_action not in ('dismiss', 'remove') then
    raise exception 'unknown action' using errcode = '22023';
  end if;
  if p_action = 'remove' then
    if p_kind = 'community_post' then
      delete from public.community_posts where id = p_id returning photo_paths into v_photos;
    elsif p_kind = 'community_comment' then
      delete from public.community_comments where id = p_id;
    elsif p_kind = 'video_review' then
      delete from public.video_reviews where id = p_id;
    elsif p_kind = 'place_review' then
      update public.place_reviews
         set hidden = true, hidden_note = left(coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Vi phạm quy tắc cộng đồng'), 500), updated_at = now()
       where id = p_id;
    else
      raise exception 'unknown kind' using errcode = '22023';
    end if;
  end if;
  update public.content_reports
     set status = case when p_action = 'remove' then 'removed' else 'dismissed' end,
         handled_by = (select auth.uid()), handled_at = now()
   where target_kind = p_kind and target_id = p_id and status = 'open';
  get diagnostics v_count = row_count;
  perform public.admin_log('report_' || p_action, p_kind, p_id::text,
    jsonb_build_object('reports', v_count, 'note', nullif(btrim(coalesce(p_note, '')), '')));
  return jsonb_build_object('resolved', v_count, 'photo_paths', coalesce(to_jsonb(v_photos), '[]'::jsonb));
end;
$$;
revoke all on function public.admin_resolve_report(text, uuid, text, text) from public, anon;
grant execute on function public.admin_resolve_report(text, uuid, text, text) to authenticated;
