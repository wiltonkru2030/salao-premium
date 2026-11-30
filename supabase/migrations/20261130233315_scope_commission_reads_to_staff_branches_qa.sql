-- Restringe leitura financeira do gerente à origem comprovada do recebimento.
create function private.manager_can_read_commission(p_org uuid,p_commission uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.has_org_role(p_org,array['manager']) and exists(
 select 1 from public.commissions c
 join public.service_order_payments p on p.org_id=c.org_id and p.id=c.service_order_payment_id
 join public.service_order_items i on i.org_id=c.org_id and i.id=c.service_order_item_id and i.order_id=p.order_id and i.professional_id=c.professional_id
 where c.org_id=p_org and c.id=p_commission and p.branch_id is not null and private.has_staff_branch_scope(p_org,p.branch_id))
$$;
create function private.manager_can_read_payout(p_org uuid,p_payout uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.has_org_role(p_org,array['manager']) and exists(
 select 1 from public.commission_payouts p where p.org_id=p_org and p.id=p_payout and p.branch_id is not null and private.has_staff_branch_scope(p_org,p.branch_id)
 and exists(select 1 from public.commission_payout_items i where i.org_id=p_org and i.payout_id=p.id)
 and not exists(select 1 from public.commission_payout_items i where i.org_id=p_org and i.payout_id=p.id and not private.manager_can_read_commission(p_org,i.commission_id)))
$$;
revoke all on function private.manager_can_read_commission(uuid,uuid),private.manager_can_read_payout(uuid,uuid) from public,anon,authenticated;
grant execute on function private.manager_can_read_commission(uuid,uuid),private.manager_can_read_payout(uuid,uuid) to authenticated;
create policy commissions_manager_branch_read on public.commissions as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or private.manager_can_read_commission(org_id,id));
create policy commission_payouts_manager_branch_read on public.commission_payouts as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or private.manager_can_read_payout(org_id,id));
create policy commission_payout_items_manager_branch_read on public.commission_payout_items as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or (private.manager_can_read_payout(org_id,payout_id) and private.manager_can_read_commission(org_id,commission_id)));
