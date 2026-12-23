-- Run only after deploying sepay-create-payment and vnpay-create-payment
-- with the trip-order guards, preserving verify_jwt=false on both endpoints.
begin;
do $$ begin
 if to_regprocedure('public.trip_order_checkout(jsonb,jsonb,uuid)') is null
  or to_regprocedure('public.trip_order_for_service(text,uuid)') is null
  or to_regprocedure('public.trip_order_payment_snapshot(uuid)') is null
  or not exists(select 1 from cron.job where jobname='ft-refresh-trip-orders' and active) then
  raise exception 'trip-order-deployment-incomplete';
 end if;
end $$;
update private.settings set value='true' where key='trip_orders_enabled';
select exists(select 1 from private.settings where key='trip_orders_enabled' and value='true') as trip_orders_enabled;
commit;
