-- A signed-in traveller's conversations with the FoodTrip assistant, so the
-- chat can be picked up again later or on another device. Only the owner
-- reads, writes or deletes them; deleting the account deletes them too.
-- `state` is what the chat panel keeps: { messages, trip, pending }. Answers
-- that showed the person's own bookings are left out by the app.
-- The 30 most recent conversations are kept per account.

begin;

create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 300000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assistant_conversations_user_idx on public.assistant_conversations (user_id, updated_at desc);
alter table public.assistant_conversations enable row level security;
revoke all on public.assistant_conversations from anon, authenticated;
grant select, insert, update, delete on public.assistant_conversations to authenticated;

create policy assistant_conversations_owner_select on public.assistant_conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy assistant_conversations_owner_insert on public.assistant_conversations
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy assistant_conversations_owner_update on public.assistant_conversations
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy assistant_conversations_owner_delete on public.assistant_conversations
  for delete to authenticated using (user_id = (select auth.uid()));

-- The owner and creation time never change; every save moves it to the top.
create function public.assistant_conversations_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
create trigger assistant_conversations_touch before update on public.assistant_conversations
  for each row execute function public.assistant_conversations_touch();

-- Keep the 30 most recent per account.
create function public.assistant_conversations_prune() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.assistant_conversations
  where user_id = new.user_id and id not in (
    select id from public.assistant_conversations where user_id = new.user_id order by updated_at desc limit 30);
  return null;
end $$;
revoke all on function public.assistant_conversations_prune() from public, anon, authenticated;
revoke all on function public.assistant_conversations_touch() from public, anon, authenticated;
create trigger assistant_conversations_prune after insert on public.assistant_conversations
  for each row execute function public.assistant_conversations_prune();

notify pgrst, 'reload schema';
commit;
