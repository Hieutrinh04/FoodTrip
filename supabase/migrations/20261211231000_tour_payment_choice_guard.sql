begin;
create or replace function public.tour_choose_payment(p_reservation uuid,p_method text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.tour_reservations; operator uuid; options jsonb; starts timestamptz;
begin
  select * into r from public.tour_reservations where id=p_reservation for update;
  if r.id is null or r.user_id is distinct from auth.uid() then raise exception 'not-your-booking' using errcode='42501'; end if;
  select t.operator_id,d.starts_at into operator,starts from public.tour_departures d join public.tours t on t.id=d.tour_id where d.id=r.departure_id;
  if r.status not in ('requested','confirmed') or r.payment_status<>'unpaid' or starts<=now() then raise exception 'payment-locked' using errcode='22023'; end if;
  if p_method is distinct from r.payment_method and exists(select 1 from public.payment_transactions
    where reservation_id=r.id and provider='sepay' and outcome='underpaid' and amount>0) then raise exception 'payment-in-progress' using errcode='22023'; end if;
  options:=public.tour_payment_options(operator);
  if coalesce(p_method,'') not in ('online','direct') or not coalesce((options->>p_method)::boolean,false) then raise exception 'payment-method-unavailable' using errcode='22023'; end if;
  update public.tour_reservations set payment_method=p_method where id=r.id;
  return options||jsonb_build_object('method',p_method);
end $$;
notify pgrst,'reload schema';
commit;
