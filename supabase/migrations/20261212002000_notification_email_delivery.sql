begin;
set local lock_timeout='5s';
alter table public.notifications
  add column email_claim_token uuid,
  add column email_next_attempt_at timestamptz,
  add column email_first_attempt_at timestamptz,
  add column email_provider_id text,
  add column email_payload jsonb;

create function private.notification_email_skip_reason(n public.notifications) returns text
language plpgsql stable security definer set search_path='' as $$
declare r public.tour_reservations; operator uuid;
begin
  if n.created_at<now()-interval '7 days' then return 'event-expired'; end if;
  if n.kind not like 'tour.%' then return null; end if;
  if coalesce(n.ref,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return 'invalid-tour-reference'; end if;
  select * into r from public.tour_reservations where id=n.ref::uuid;
  if r.id is null then return 'tour-unavailable'; end if;
  select t.operator_id into operator from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=r.departure_id;
  if n.user_id is distinct from r.user_id and not exists(select 1 from public.tour_members m where m.operator_id=operator and m.user_id=n.user_id and m.role in ('owner','manager')) then return 'recipient-access-removed'; end if;
  if (n.kind='tour.requested' and r.status<>'requested')
    or (n.kind='tour.confirmed' and (r.status<>'confirmed' or r.payment_status<>'unpaid'))
    or (n.kind in ('tour.refund_pending','tour.refund_account') and r.refund_status is distinct from 'pending') then return 'tour-state-superseded'; end if;
  return null;
end $$;
revoke all on function private.notification_email_skip_reason(public.notifications) from public,anon,authenticated,service_role;

create function public.claim_notification_emails_v2(p_limit int default 10) returns setof public.notifications
language plpgsql security definer set search_path='' as $$
begin
  update public.notifications n set email_status='failed',email_error='retry-window-exhausted',email_claim_token=null
    where email_status='pending' and (email_claimed_at is null or email_claimed_at<now()-interval '5 minutes')
    and (email_attempts>=3 or email_first_attempt_at<now()-interval '23 hours');
  return query update public.notifications n set email_claimed_at=now(),email_claim_token=gen_random_uuid(),
    email_first_attempt_at=coalesce(n.email_first_attempt_at,now()),email_attempts=n.email_attempts+1
    where n.id in (select x.id from public.notifications x where x.email_status='pending'
      and (x.email_next_attempt_at is null or x.email_next_attempt_at<=now())
      and (x.email_claimed_at is null or x.email_claimed_at<now()-interval '5 minutes')
      order by x.created_at,x.id limit least(greatest(coalesce(p_limit,10),1),10) for update skip locked)
    returning n.*;
end $$;

-- Freeze the exact provider payload before sending. Retried HTTP requests keep
-- their original content and idempotency key, even if configuration changes.
create function public.prepare_notification_email(p_id uuid,p_token uuid,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare n public.notifications; reason text;
begin
  select * into n from public.notifications where id=p_id for update;
  if n.id is null or n.email_status<>'pending' or n.email_claim_token is distinct from p_token or p_token is null then raise exception 'email-claim-lost'; end if;
  reason:=private.notification_email_skip_reason(n);
  if reason is not null then
    update public.notifications set email_status='skipped',email_error=reason,email_claim_token=null,email_claimed_at=null where id=n.id;
    return jsonb_build_object('skipped',reason);
  end if;
  if n.email_payload is null then
    if jsonb_typeof(p_payload)<>'object' or coalesce(p_payload->>'to','')='' or coalesce(p_payload->>'html','')='' or octet_length(p_payload::text)>50000 then raise exception 'invalid-email-payload'; end if;
    update public.notifications set email_payload=p_payload where id=n.id;
    return jsonb_build_object('payload',p_payload);
  end if;
  return jsonb_build_object('payload',n.email_payload);
end $$;

create function public.finish_notification_email(p_id uuid,p_token uuid,p_status text,p_error text default null,p_provider_id text default null) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_status not in ('sent','pending','failed','skipped') then raise exception 'invalid-email-status'; end if;
  update public.notifications set email_status=case when p_status='pending' and email_attempts>=3 then 'failed' else p_status end,
    email_error=left(p_error,300),email_provider_id=coalesce(p_provider_id,email_provider_id),
    email_next_attempt_at=case when p_status='pending' then now()+make_interval(secs=>60*email_attempts*email_attempts) else null end,
    email_claimed_at=null,email_claim_token=null
    where id=p_id and email_status='pending' and email_claim_token=p_token and p_token is not null;
  return found;
end $$;
revoke all on function public.claim_notification_emails(int) from service_role;
revoke all on function public.claim_notification_emails_v2(int),public.prepare_notification_email(uuid,uuid,jsonb),public.finish_notification_email(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_notification_emails_v2(int),public.prepare_notification_email(uuid,uuid,jsonb),public.finish_notification_email(uuid,uuid,text,text,text) to service_role;

create function public.admin_notification_email_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'not-admin' using errcode='42501'; end if;
  return (select jsonb_build_object('pending',count(*) filter(where email_status='pending'),
    'failed',count(*) filter(where email_status='failed'),'accepted',count(*) filter(where email_status='sent'),
    'skipped',count(*) filter(where email_status='skipped')) from public.notifications where created_at>now()-interval '7 days');
end $$;
revoke all on function public.admin_notification_email_status() from public,anon;
grant execute on function public.admin_notification_email_status() to authenticated;
notify pgrst,'reload schema';
commit;
