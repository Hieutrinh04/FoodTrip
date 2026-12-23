-- Hotel overview reports stored payable values, not Demo catalogue prices.
-- These are hotel booking totals, not platform commission or a bank ledger.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not-admin' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'bookings', coalesce((select jsonb_object_agg(payment_status, n) from (
      select payment_status, count(*) as n from public.bookings group by payment_status) s), '{}'::jsonb),
    'revenue_paid', (select coalesce(sum(coalesce(transfer_total,total_price)), 0) from public.bookings where payment_status = 'paid' and coalesce(payment_txn_ref,'')<>'DEMO'),
    'revenue_30d', (select coalesce(sum(coalesce(transfer_total,total_price)), 0) from public.bookings where payment_status = 'paid' and coalesce(payment_txn_ref,'')<>'DEMO' and paid_at > now() - interval '30 days'),
    'pending_amount', (select coalesce(sum(coalesce(transfer_total,total_price)), 0) from public.bookings where payment_status = 'pending'),
    'refunded_amount', (select coalesce(sum(refund_amount), 0) from public.bookings where refund_status = 'completed' and coalesce(payment_txn_ref,'')<>'DEMO'),
    'payments_attention', (select count(*) from public.payment_transactions where provider='sepay' and outcome in ('underpaid', 'no-booking', 'not-pending', 'wrong-account', 'seats-gone', 'pay-operator')),
    'partner_applications', (select count(*) from public.partner_applications where status = 'pending'),
    'hotel_rejected_paid', (select count(*) from public.bookings where payment_status = 'paid' and coalesce(payment_txn_ref,'')<>'DEMO' and fulfillment_status = 'rejected' and refund_status = 'pending'),
    'posts', (select count(*) from public.community_posts),
    'comments', (select count(*) from public.community_comments),
    'messages_open', (select count(*) from public.contact_messages where handled_at is null),
    'subscribers', (select count(*) from public.newsletter_subscribers),
    'video_reviews', (select count(*) from public.video_reviews),
    'itineraries', (select count(*) from public.itineraries),
    'saved_places', (select count(*) from public.saved_places),
    'by_day', (select jsonb_agg(jsonb_build_object(
        'day', d::date,
        'signups', (select count(*) from auth.users u where u.created_at >= d and u.created_at < d + interval '1 day'),
        'bookings', (select count(*) from public.bookings b where b.created_at >= d and b.created_at < d + interval '1 day'),
        'revenue', (select coalesce(sum(coalesce(b.transfer_total,b.total_price)), 0) from public.bookings b where b.payment_status = 'paid' and coalesce(b.payment_txn_ref,'')<>'DEMO' and b.paid_at >= d and b.paid_at < d + interval '1 day')
      ) order by d)
      from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') as d)
  );
end;
$$;
revoke all on function public.admin_overview() from public,anon;
grant execute on function public.admin_overview() to authenticated;
notify pgrst,'reload schema';
commit;
