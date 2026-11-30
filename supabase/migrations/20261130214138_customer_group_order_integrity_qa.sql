CREATE OR REPLACE FUNCTION private.start_appointment_service_order(p_appointment_id uuid, p_existing_order_id uuid DEFAULT NULL::uuid, p_force_new boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_appt public.appointments%rowtype; v_order public.service_orders%rowtype; v_created boolean:=false; v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_appt from public.appointments where id=p_appointment_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
 if private.has_org_role(v_appt.org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(v_appt.org_id, v_appt.branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
  if not coalesce((
    private.has_org_role(v_appt.org_id,array['owner','admin','manager','receptionist'])
    or private.professional_app_scope(v_appt.org_id)='all'
    or v_appt.professional_id=private.current_professional_id(v_appt.org_id)
  ),false) then raise exception 'Sem permissão para iniciar este atendimento.'; end if;
  if v_appt.status in ('cancelled','completed','no_show') then raise exception 'Este agendamento não pode iniciar atendimento.'; end if;
  if v_appt.service_id is null then raise exception 'Vincule um serviço ao agendamento antes de iniciar.'; end if;
  if p_existing_order_id is not null then
    select * into v_order from public.service_orders
     where org_id=v_appt.org_id and id=p_existing_order_id and customer_id=v_appt.customer_id
       and status in ('open','in_progress','partially_paid','awaiting_payment') for update;
    if not found then raise exception 'A comanda selecionada não está aberta para este cliente.'; end if;
  elsif not p_force_new and v_appt.service_order_id is not null then
    select * into v_order from public.service_orders where org_id=v_appt.org_id and id=v_appt.service_order_id
      and status in ('open','in_progress','partially_paid','awaiting_payment') for update;
  end if;
  if v_order.id is not null then
   if v_order.branch_id is distinct from v_appt.branch_id or v_order.customer_id is distinct from v_appt.customer_id then raise exception 'A comanda deve pertencer à mesma unidade e cliente.' using errcode='23514';end if;
   if private.has_org_role(v_order.org_id, array['manager','receptionist'])
      and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
     raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
   end if;
  end if;
  if v_order.id is null then
    insert into public.service_orders(org_id,branch_id,customer_id,appointment_id,assigned_professional_id,status,notes,created_by,created_by_type)
    values(v_appt.org_id,v_appt.branch_id,v_appt.customer_id,v_appt.id,v_appt.professional_id,'in_progress',
      v_appt.notes,v_user,case when private.has_org_role(v_appt.org_id,array['professional']) then 'professional' else 'salon' end)
    returning * into v_order;
    v_created:=true;
  else
    update public.service_orders set status='in_progress',updated_at=now()
     where id=v_order.id and org_id=v_order.org_id returning * into v_order;
  end if;
  if not exists(select 1 from public.service_order_items where org_id=v_appt.org_id and source_appointment_id=v_appt.id) then
    insert into public.service_order_items(org_id,order_id,item_type,service_id,professional_id,source_appointment_id,description,quantity,unit_price,discount,total,performed_at,created_by)
    values(v_appt.org_id,v_order.id,'service',v_appt.service_id,v_appt.professional_id,v_appt.id,
      v_appt.service_name,1,v_appt.price,0,v_appt.price,now(),v_user);
  end if;
  update public.appointments set service_order_id=v_order.id,
    comanda_strategy=case when v_created then 'new_on_arrival' else 'reuse_open' end,
    status='in_progress',arrived_at=coalesce(arrived_at,now()),updated_at=now()
   where org_id=v_appt.org_id and id=v_appt.id;
  return jsonb_build_object('order_id',v_order.id,'order_number',v_order.order_number,'created',v_created,'reused',not v_created,'status',v_order.status);
end;
$function$;
-- Grupo: serialize abertura por grupo antes de bloquear atendimentos; nunca mistura unidades ou clientes.
create or replace function private.start_appointment_group_service_order(p_appointment_id uuid,p_existing_order_id uuid default null,p_force_new boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a public.appointments%rowtype;g public.appointment_groups%rowtype;v_row record;v_order public.service_orders%rowtype;v_existing uuid;v_distinct integer;v_result jsonb;v_count integer:=0;
begin
 if auth.uid() is null then raise exception 'Autenticação necessária.' using errcode='42501';end if;
 select * into a from public.appointments where id=p_appointment_id;
 if not found then raise exception 'Atendimento indisponível.' using errcode='42501';end if;
 if a.appointment_group_id is null then return private.start_appointment_service_order(p_appointment_id,p_existing_order_id,p_force_new);end if;
 if not private.has_org_role(a.org_id,array['owner','admin','manager','receptionist']) or not private.has_staff_branch_scope(a.org_id,a.branch_id) then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='42501';end if;
 select * into g from public.appointment_groups where org_id=a.org_id and id=a.appointment_group_id for update;
 if not found or g.branch_id is distinct from a.branch_id or g.customer_id is distinct from a.customer_id then raise exception 'Grupo inconsistente.' using errcode='23514';end if;
 perform 1 from public.appointments x where x.org_id=g.org_id and x.appointment_group_id=g.id order by x.id for update;
 if exists(select 1 from public.appointments x where x.org_id=g.org_id and x.appointment_group_id=g.id and (x.branch_id is distinct from g.branch_id or x.customer_id is distinct from g.customer_id)) then raise exception 'Grupo com unidade ou cliente divergente.' using errcode='23514';end if;
 select count(distinct x.service_order_id) into v_distinct from public.appointments x where x.org_id=g.org_id and x.appointment_group_id=g.id and x.service_order_id is not null;
 if v_distinct>1 then raise exception 'Grupo ligado a comandas diferentes. Consulte a recepção.' using errcode='23514';end if;
 select x.service_order_id into v_existing from public.appointments x where x.org_id=g.org_id and x.appointment_group_id=g.id and x.service_order_id is not null limit 1;
 if v_existing is not null and (coalesce(p_force_new,false) or (p_existing_order_id is not null and p_existing_order_id<>v_existing)) then raise exception 'O grupo já possui comanda vinculada.' using errcode='23514';end if;
 v_existing:=coalesce(v_existing,p_existing_order_id);
 if v_existing is not null then
  select * into v_order from public.service_orders x where x.id=v_existing and x.org_id=g.org_id and x.branch_id=g.branch_id and x.customer_id=g.customer_id for update;
  if not found or v_order.status not in ('open','in_progress','awaiting_payment') or exists(select 1 from public.service_order_payments p where p.org_id=g.org_id and p.order_id=v_existing) then raise exception 'Comanda incompatível ou com recebimentos.' using errcode='23514';end if;
  if exists(select 1 from public.appointments x where x.org_id=g.org_id and x.service_order_id=v_existing and x.appointment_group_id is distinct from g.id) then raise exception 'Comanda vinculada a outro atendimento.' using errcode='23514';end if;
 end if;
 for v_row in select x.id from public.appointments x where x.org_id=g.org_id and x.appointment_group_id=g.id and x.status not in ('cancelled','completed','no_show') order by x.starts_at,x.id loop
  v_result:=private.start_appointment_service_order(v_row.id,v_existing,false);
  v_existing:=(v_result->>'order_id')::uuid;v_count:=v_count+1;
 end loop;
 if v_count=0 then raise exception 'Não há serviços ativos neste atendimento.' using errcode='23514';end if;
 update public.appointment_groups set status='in_progress',updated_at=now() where org_id=g.org_id and id=g.id;
 return v_result||jsonb_build_object('service_count',v_count,'group_id',g.id);
end $$;
-- Entrada individual pública não contorna a regra do grupo.
create or replace function public.start_appointment_service_order(p_appointment_id uuid,p_existing_order_id uuid default null,p_force_new boolean default false) returns jsonb
language sql security invoker set search_path='' as $$select private.start_appointment_group_service_order($1,$2,$3)$$;
