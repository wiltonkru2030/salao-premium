-- Atualiza o estado de grupos originados na cliente quando um serviço ainda não iniciado é cancelado.
-- Não altera cupons usados, itens de comanda ou recebimentos.
create function private.sync_professional_customer_group_cancel() returns trigger
language plpgsql security definer set search_path='' as $$
declare gid uuid:=old.appointment_group_id; ord uuid; st text;
begin
 if gid is null or old.booking_source<>'customer' or new.status not in ('cancelled','no_show') or old.status=new.status then return new;end if;
 perform 1 from public.appointment_groups g where g.id=gid and g.org_id=old.org_id for update;
 select m.order_id into ord from private.professional_customer_group_orders m where m.group_id=gid;
 if ord is null then return new;end if;
 if old.service_order_id is not null or exists(select 1 from public.service_order_items i where i.order_id=ord and i.source_appointment_id=old.id) then
  raise exception 'Serviço já lançado na comanda. Consulte a administração para ajuste financeiro.' using errcode='23514';
 end if;
 if exists(select 1 from public.appointments a where a.appointment_group_id=gid and a.id<>old.id and a.status not in ('completed','cancelled','no_show')) then return new;end if;
 select o.status into st from public.service_orders o where o.id=ord and o.org_id=old.org_id for update;
 if st not in ('open','in_progress','awaiting_payment') or exists(select 1 from public.service_order_payments p where p.order_id=ord) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514';end if;
 if not exists(select 1 from public.appointments a where a.appointment_group_id=gid and a.id<>old.id and a.status='completed' and a.service_order_id=ord) then raise exception 'Grupo sem serviço concluído: consulte a administração.' using errcode='23514';end if;
 update public.service_orders set status='awaiting_payment',updated_at=now() where id=ord;
 update public.appointment_groups set status='completed',updated_at=now() where id=gid;
 return new;
end $$;
revoke all on function private.sync_professional_customer_group_cancel() from public,anon,authenticated;
create trigger appointments_guard_customer_group_cancel before update of status on public.appointments for each row execute function private.sync_professional_customer_group_cancel();
CREATE OR REPLACE FUNCTION private.cancel_service_order(p_order_id uuid, p_refund_payments boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid());v_order public.service_orders%rowtype;v_payment record;v_register_id uuid;v_refund_total numeric:=0;v_refund_count integer:=0;v_movement uuid;
begin
 if v_user is null then raise exception 'Autenticação necessária.'; end if;
 select * into v_order from public.service_orders where id=p_order_id for update;
 if not found then raise exception 'Comanda não encontrada.'; end if;
  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
 if not private.has_org_role(v_order.org_id,array['owner','admin','manager','receptionist']) then raise exception 'Sem permissão para cancelar esta comanda.'; end if;
 if v_order.status in ('closed','cancelled') then raise exception 'Esta comanda não pode ser cancelada por este fluxo.'; end if;
 if exists(select 1 from private.professional_customer_group_orders m join public.appointments a on a.appointment_group_id=m.group_id where m.order_id=v_order.id and a.status not in ('completed','cancelled','no_show')) then raise exception 'Conclua ou cancele os serviços pendentes pela Agenda antes de cancelar a comanda.' using errcode='23514';end if;
 -- Serializa com repasse de comissão antes de verificar se existe comissão paga.
 perform c.id from public.commissions c join public.service_order_items i on i.org_id=c.org_id and i.id=c.service_order_item_id where c.org_id=v_order.org_id and i.order_id=v_order.id order by c.created_at,c.id for update of c;
 if exists(select 1 from public.commissions c join public.service_order_items i on i.id=c.service_order_item_id where i.org_id=v_order.org_id and i.order_id=v_order.id and (c.status='paid' or c.payout_id is not null)) then
  raise exception 'Há comissões já pagas. Faça o ajuste financeiro das comissões antes de cancelar.';
 end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=v_order.org_id and p.order_id=v_order.id and p.status='confirmed') then
  if not p_refund_payments then raise exception 'Esta comanda tem recebimentos. Confirme o estorno integral para cancelar.'; end if;
  if not private.has_org_role(v_order.org_id,array['owner','admin','manager','finance']) then raise exception 'Somente administração ou financeiro pode estornar pagamentos.'; end if;
  select id into v_register_id from public.cash_registers where org_id=v_order.org_id and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist']))) and status='open' order by (branch_id is not null) desc,opened_at desc limit 1 for update;
  if v_register_id is null then raise exception 'Abra o Caixa da unidade para registrar os estornos.'; end if;
  for v_payment in select * from public.service_order_payments where org_id=v_order.org_id and order_id=v_order.id and status='confirmed' order by paid_at,id for update loop
   insert into public.cash_movements(org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by)
   values(v_order.org_id,v_order.branch_id,v_register_id,v_order.id,'expense','service_order_refund','Estorno do pagamento da Comanda #'||v_order.order_number,v_payment.amount,v_payment.payment_method,v_user)
   returning id into v_movement;
   update public.service_order_payments set status='refunded',refund_cash_movement_id=v_movement,refunded_at=clock_timestamp(),refunded_by=v_user where id=v_payment.id;
   v_refund_total:=v_refund_total+v_payment.amount;v_refund_count:=v_refund_count+1;
  end loop;
  update public.commissions c set status='cancelled'
   where c.org_id=v_order.org_id and c.status in ('pending','approved')
     and c.service_order_payment_id in (select p.id from public.service_order_payments p where p.org_id=v_order.org_id and p.order_id=v_order.id and p.status='refunded');
 end if;
 update public.service_orders set status='cancelled',updated_at=clock_timestamp() where org_id=v_order.org_id and id=v_order.id;
 update public.appointments set status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp())
  where org_id=v_order.org_id and service_order_id=v_order.id and status not in ('cancelled','completed','no_show');
 update public.appointment_groups g set status='cancelled',updated_at=clock_timestamp()
  where g.org_id=v_order.org_id and exists(select 1 from public.appointments a where a.org_id=v_order.org_id and a.appointment_group_id=g.id and a.service_order_id=v_order.id)
    and not exists(select 1 from public.appointments a where a.org_id=v_order.org_id and a.appointment_group_id=g.id and a.status not in ('cancelled','completed','no_show'));
 return jsonb_build_object('order_id',v_order.id,'status','cancelled','refunded_amount',v_refund_total,'refunded_payments',v_refund_count);
end;
$function$;
