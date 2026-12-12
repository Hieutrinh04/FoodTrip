-- Profile photos, and a person deleting their own account.
begin;

-- Avatars: public to read (they appear beside the person's name), written only
-- inside the owner's own folder: <user id>/<anything>.jpg|png|webp.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy avatars_owner_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,60}\.(jpg|png|webp)$'
);
create policy avatars_owner_read on storage.objects for select to authenticated using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy avatars_owner_delete on storage.objects for delete to authenticated using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Why an account cannot be deleted yet, as codes the page explains. Deleting
-- removes everything the account owns (bookings cascade), so records that
-- others rely on must be settled first:
--   admin            an administrator must be removed by another administrator
--   stay-partner     owner or staff of a property
--   tour-partner     member or applicant of a tour operator
--   booking-active   a room booking waiting for payment
--   booking-record   a paid or refunded room booking (the hotel's and the
--                    accounts' record of a payment)
--   tour-record      any tour reservation (the operator's record)
create function public.account_deletion_blockers(p_user uuid default null) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := coalesce(p_user, auth.uid()); r text[] := '{}';
begin
  -- A signed-in person asks only about themselves. A call with no user in the
  -- token can only be the service role: anon has no execute grant.
  if v is null then raise exception 'auth-required' using errcode = '42501'; end if;
  if p_user is not null and auth.uid() is not null and p_user <> auth.uid() then
    raise exception 'not-allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.admin_users where user_id = v) then r := array_append(r, 'admin'); end if;
  if exists (select 1 from public.property_managers where user_id = v) then r := array_append(r, 'stay-partner'); end if;
  if exists (select 1 from public.tour_members where user_id = v)
    or exists (select 1 from public.tour_operators where applicant_id = v) then r := array_append(r, 'tour-partner'); end if;
  if exists (select 1 from public.bookings where user_id = v and payment_status = 'pending') then r := array_append(r, 'booking-active'); end if;
  if exists (select 1 from public.bookings where user_id = v and payment_status in ('paid', 'refunded')) then r := array_append(r, 'booking-record'); end if;
  if exists (select 1 from public.tour_reservations where user_id = v) then r := array_append(r, 'tour-record'); end if;
  return r;
end $$;
revoke all on function public.account_deletion_blockers(uuid) from public, anon;
grant execute on function public.account_deletion_blockers(uuid) to authenticated, service_role;

-- Called by the delete-account Edge Function (service role) right before it
-- deletes the auth user. Checks again inside the same call, so a booking made
-- after the page loaded still stops the deletion, then clears the rows whose
-- foreign keys would otherwise block it. Everything else cascades.
create function public.prepare_account_deletion(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Executable by the service role only (grants below); a token with a user is refused too.
  if auth.uid() is not null then raise exception 'not-allowed' using errcode = '42501'; end if;
  if cardinality(public.account_deletion_blockers(p_user)) > 0 then
    raise exception 'account-has-records' using errcode = 'P0001';
  end if;
  delete from public.mock_sepay_requests where user_id = p_user;
  perform public.admin_log('account.deleted_by_owner', 'auth.users', p_user::text);
end $$;
revoke all on function public.prepare_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.prepare_account_deletion(uuid) to service_role;

commit;
