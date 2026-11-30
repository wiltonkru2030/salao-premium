-- Carteira da própria identidade: reaproveita a elegibilidade de ofertas notificadas.
-- Descontos registrados não representam pagamento ou economia efetivamente liquidada.
create function private.get_my_customer_coupon_wallet() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'offers',coalesce((
 select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.notification_id) from (
 select n.id notification_id,n.created_at,n.title,o.name salon_name,
 private.get_my_notified_coupon(n.id) coupon
 from public.customer_notifications n join public.organizations o on o.id=n.org_id
 where n.auth_user_id=auth.uid() and n.kind='coupon_available'
 order by n.created_at desc,n.id limit 100
 ) x),'[]'::jsonb),
 'history',coalesce((
 select jsonb_agg(to_jsonb(x) order by x.redeemed_at desc nulls last,x.redemption_id) from (
 select r.id redemption_id,o.name salon_name,r.redeemed_at,r.original_amount,r.discount_amount,r.final_amount,
 h.coupon_code_snapshot code,
 case when exists(select 1 from private.get_my_customer_appointments() a where a.appointment_id=r.appointment_id) then r.appointment_id else null end appointment_id
 from public.customer_coupon_redemptions r join public.organizations o on o.id=r.org_id
 left join public.appointment_holds h on h.id=r.hold_id and h.auth_user_id=r.auth_user_id and h.org_id=r.org_id
 where r.auth_user_id=auth.uid() and r.status='redeemed'
 order by r.redeemed_at desc nulls last,r.id limit 100
 ) x),'[]'::jsonb))
 where auth.uid() is not null
$$;
create function public.get_my_customer_coupon_wallet() returns jsonb language sql stable security invoker set search_path='' as $$select private.get_my_customer_coupon_wallet()$$;
revoke all on function private.get_my_customer_coupon_wallet(),public.get_my_customer_coupon_wallet() from public,anon,authenticated;
grant execute on function private.get_my_customer_coupon_wallet(),public.get_my_customer_coupon_wallet() to authenticated;
comment on function public.get_my_customer_coupon_wallet() is 'Até 100 avisos e 100 usos recentes da própria conta. Revalida oferta e omite código indisponível. Não representa pagamento.';
