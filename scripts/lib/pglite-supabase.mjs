// Hosted Supabase auth/storage/cron test doubles, matching the full schema suite.
import {PGlite} from '@electric-sql/pglite'
import {readdir,readFile} from 'node:fs/promises'
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage; create schema extensions; create schema cron;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz, banned_until timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_user::text $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
  create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, factor_type text default 'totp', status text not null default 'unverified');
  create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
  create publication supabase_realtime;
  create table cron.job(jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname,schedule,command) values(n,s,c) on conflict(jobname) do update set schedule=excluded.schedule, command=excluded.command returning jobid $$;
  create function cron.unschedule(n text) returns boolean language sql as $$ delete from cron.job where jobname=n returning true $$;
  grant usage on schema auth, public, storage to anon, authenticated, service_role;
  grant execute on all functions in schema auth to anon, authenticated, service_role;
  -- Hosted Supabase grants directly to the API roles, not only to PUBLIC.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`
export async function createTestDatabase(){
 const db=new PGlite();await db.exec(SUPABASE_STUBS);
 const root=new URL('../../supabase/migrations/',import.meta.url);
 for(const name of (await readdir(root)).filter(n=>n.endsWith('.sql')).sort())await db.exec((await readFile(new URL(name,root),'utf8')).replace(/create extension[^;]*;/gi,''));
 return db
}
