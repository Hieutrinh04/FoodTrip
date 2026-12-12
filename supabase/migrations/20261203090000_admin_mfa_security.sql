-- Two-step sign-in (TOTP) for administrators, and a security overview.
--
-- An administrator who has turned on two-step sign-in is an administrator only
-- in a session that passed it (JWT "aal" = aal2): a stolen password alone no
-- longer opens the admin data. One who has not turned it on keeps working as
-- before, so nobody is locked out; the Security tab shows who still lacks it.
-- Every admin policy and function goes through is_admin(), so this one change
-- covers them all.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admin_users where user_id = (select auth.uid()))
    and (
      coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
    )
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Admin: who administers FoodTrip and whether each uses two-step sign-in, how
-- many accounts use it, and any public table left without row level security.
create function public.admin_security_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode = '42501'; end if;
  return jsonb_build_object(
    'admins', coalesce((select jsonb_agg(jsonb_build_object(
        'email', u.email,
        'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'),
        'last_sign_in_at', u.last_sign_in_at) order by u.email)
      from public.admin_users a join auth.users u on u.id = a.user_id), '[]'::jsonb),
    'users', (select count(*) from auth.users),
    'mfa_users', (select count(distinct f.user_id) from auth.mfa_factors f where f.status = 'verified'),
    'tables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'),
    'tables_without_rls', coalesce((select jsonb_agg(c.relname order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), '[]'::jsonb),
    'policies', (select count(*) from pg_policies where schemaname = 'public'),
    'session_aal', coalesce((select auth.jwt()) ->> 'aal', 'aal1'));
end $$;
revoke all on function public.admin_security_overview() from public, anon;
grant execute on function public.admin_security_overview() to authenticated;

notify pgrst, 'reload schema';
commit;
