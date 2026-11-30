-- Atendimento individualizado de reservas da cliente, com preço confirmado e grupo serializado.
create table private.professional_customer_group_orders(
 group_id uuid primary key references public.appointment_groups(id) on delete restrict,
 order_id uuid not null unique references public.service_orders(id) on delete restrict
);
alter table private.professional_customer_group_orders enable row level security;
revoke all on private.professional_customer_group_orders from public,anon,authenticated;
create function private.attend_customer_booking(target_org uuid,unit uuid,target_appointment uuid,operation text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prof uuid:=private.current_professional_id(target_org); a public.appointments%rowtype; g public.appointment_groups%rowtype; o public.service_orders%rowtype; new_item_key uuid; ord uuid; all_done boolean; group_key uuid;
begin
 if auth.uid() is null or prof is null or unit is null or private.professional_selected_branch(target_org,unit) is distinct from unit then raise exception 'Unidade não autorizada.' using errcode='42501';end if;
 if operation is null or operation not in ('start','finish') then raise exception 'Operação inválida.' using errcode='22023';end if;
 select x.appointment_group_id into group_key from public.appointments x where x.id=target_appointment and x.org_id=target_org and x.branch_id=unit and x.professional_id=prof and x.booking_source='customer';
 if not found then raise exception 'Atendimento não autorizado.' using errcode='42501';end if;
 if group_key is not null then
  select * into g from public.appointment_groups x where x.id=group_key and x.org_id=target_org and x.branch_id=unit for update;
  if not found then raise exception 'Grupo indisponível.' using errcode='23514';end if;
  perform 1 from public.appointments x where x.org_id=target_org and x.appointment_group_id=g.id order by x.id for update;
 end if;
 select * into a from public.appointments x where x.id=target_appointment and x.org_id=target_org and x.branch_id=unit and x.professional_id=prof and x.booking_source='customer' for update;
 if not found or a.appointment_group_id is distinct from group_key then raise exception 'Atendimento alterado.' using errcode='42501';end if;
 if a.customer_id is null or a.service_id is null then raise exception 'Atendimento incompleto.' using errcode='23514';end if;
 if group_key is not null then
  if g.customer_id is distinct from a.customer_id or exists(select 1 from public.appointments x where x.appointment_group_id=g.id and (x.org_id is distinct from target_org or x.branch_id is distinct from unit or x.customer_id is distinct from a.customer_id or x.booking_source<>'customer')) then raise exception 'Grupo inconsistente.' using errcode='23514';end if;
  select m.order_id into ord from private.professional_customer_group_orders m where m.group_id=g.id;
  if exists(select 1 from public.appointments x where x.appointment_group_id=g.id and x.service_order_id is not null and x.service_order_id is distinct from ord) then raise exception 'Grupo já gerenciado pela recepção.' using errcode='23514';end if;
 else ord:=a.service_order_id;end if;
 if ord is not null then
  select * into o from public.service_orders x where x.id=ord and x.org_id=target_org and x.branch_id=unit and x.customer_id=a.customer_id for update;
  if not found then raise exception 'Comanda indisponível.' using errcode='23514';end if;
  if group_key is null and (o.appointment_id is distinct from a.id or o.assigned_professional_id is distinct from prof or exists(select 1 from public.appointments x where x.service_order_id=o.id and x.id<>a.id)) then raise exception 'Comanda compartilhada.' using errcode='23514';end if;
  if a.service_order_id=o.id and exists(select 1 from public.service_order_items x where x.order_id=o.id and x.org_id=target_org and x.source_appointment_id=a.id and x.professional_id=prof and x.total=a.price) then
   if operation='start' and a.status='in_progress' and o.status='in_progress' or operation='finish' and a.status='completed' and o.status in ('in_progress','awaiting_payment','partially_paid','closed') then return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);end if;
  end if;
  if o.status not in ('open','in_progress') or exists(select 1 from public.service_order_payments p where p.order_id=o.id) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514';end if;
 end if;
 if operation='start' then
  if a.status not in ('scheduled','confirmed','arrived') or a.service_order_id is not null or a.price is null or a.price<0 then raise exception 'Atendimento indisponível.' using errcode='23514';end if;
  if not exists(select 1 from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof where s.org_id=target_org and s.id=a.service_id and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null)) then raise exception 'Serviço indisponível.' using errcode='23514';end if;
  if not exists(select 1 from public.appointment_holds h where h.org_id=target_org and h.branch_id=unit and h.confirmed_appointment_id=a.id and h.status='confirmed' and h.service_id=a.service_id and h.professional_id=prof and h.coupon_final_amount=a.price) then raise exception 'Confira o valor contratado com a recepção.' using errcode='23514';end if;
  if exists(select 1 from public.service_order_items x where x.org_id=target_org and x.source_appointment_id=a.id) then raise exception 'Serviço já lançado.' using errcode='23514';end if;
  if ord is null then
   insert into public.service_orders(org_id,branch_id,customer_id,appointment_id,assigned_professional_id,status,created_by,created_by_type) values(target_org,unit,a.customer_id,a.id,prof,'in_progress',auth.uid(),'professional') returning * into o;
   ord:=o.id;
   if group_key is not null then insert into private.professional_customer_group_orders(group_id,order_id) values(g.id,ord);end if;
  end if;
  new_item_key:=gen_random_uuid();
  insert into private.professional_order_item_authorizations values(txid_current(),new_item_key,target_org,ord,auth.uid(),'INSERT');
  insert into public.service_order_items(id,org_id,order_id,item_type,service_id,professional_id,source_appointment_id,description,quantity,unit_price,discount,total,performed_at,created_by) values(new_item_key,target_org,ord,'service',a.service_id,prof,a.id,a.service_name,1,a.price,0,a.price,now(),auth.uid());
  delete from private.professional_order_item_authorizations x where x.transaction_id=txid_current() and x.item_id=new_item_key;
  update public.appointments set service_order_id=ord,status='in_progress',arrived_at=coalesce(arrived_at,now()),updated_at=now() where id=a.id;
  if group_key is not null then update public.appointment_groups set status='in_progress',updated_at=now() where id=g.id;end if;
  return jsonb_build_object('id',a.id,'status','in_progress','order_id',ord,'order_status','in_progress');
 end if;
 if a.status<>'in_progress' or a.service_order_id is distinct from ord or ord is null or not exists(select 1 from public.service_order_items x where x.order_id=ord and x.source_appointment_id=a.id and x.professional_id=prof and x.total=a.price) then raise exception 'Atendimento indisponível para conclusão.' using errcode='23514';end if;
 update public.appointments set status='completed',completed_at=coalesce(completed_at,now()),updated_at=now() where id=a.id;
 all_done:=group_key is null or not exists(select 1 from public.appointments x where x.appointment_group_id=group_key and x.status not in ('completed','cancelled','no_show'));
 if all_done then
  update public.service_orders set status='awaiting_payment',updated_at=now() where id=ord;
  if group_key is not null then update public.appointment_groups set status='completed',updated_at=now() where id=g.id;end if;
 end if;
 return jsonb_build_object('id',a.id,'status','completed','order_id',ord,'order_status',case when all_done then 'awaiting_payment' else 'in_progress' end);
end $$;
revoke all on function private.attend_customer_booking(uuid,uuid,uuid,text) from public,anon,authenticated;
create function private.guard_professional_customer_group_payment() returns trigger language plpgsql security definer set search_path='' as $$
declare gid uuid;
begin
 select m.group_id into gid from private.professional_customer_group_orders m where m.order_id=new.order_id;
 if gid is not null and (exists(select 1 from public.appointments a where a.appointment_group_id=gid and a.status not in ('completed','cancelled','no_show')) or exists(select 1 from public.appointments a where a.appointment_group_id=gid and a.status='completed' and (a.service_order_id is distinct from new.order_id or not exists(select 1 from public.service_order_items i where i.order_id=new.order_id and i.source_appointment_id=a.id and i.professional_id=a.professional_id and i.total=a.price))) or exists(select 1 from public.service_order_items i join public.appointments a on a.id=i.source_appointment_id where i.order_id=new.order_id and a.status in ('cancelled','no_show'))) then raise exception 'Finalize e confira todos os serviços do grupo antes de receber.' using errcode='23514';end if;
 return new;
end $$;
revoke all on function private.guard_professional_customer_group_payment() from public,anon,authenticated;
create trigger professional_customer_group_payment_guard before insert on public.service_order_payments for each row execute function private.guard_professional_customer_group_payment();
CREATE OR REPLACE FUNCTION private.enforce_professional_service_order_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare service_name text; service_price numeric; prof uuid;
begin
 if private.has_org_role(new.org_id,array['professional']) then
  prof:=private.current_professional_id(new.org_id);
  if prof is null or new.professional_id is distinct from prof then raise exception 'Item não autorizado.' using errcode='42501'; end if;
  if tg_op='UPDATE' and old.source_appointment_id is not null and exists(select 1 from public.appointment_holds h where h.confirmed_appointment_id=old.source_appointment_id and h.status='confirmed' and (h.coupon_id is not null or exists(select 1 from private.professional_customer_group_orders m where m.order_id=old.order_id))) then raise exception 'Preserve o valor contratado pela cliente.' using errcode='23514';end if;
  if exists(select 1 from private.professional_order_item_authorizations a
    where a.transaction_id=txid_current() and a.item_id=new.id and a.org_id=new.org_id and a.order_id=new.order_id and a.actor_id=auth.uid() and a.operation=tg_op) then
   return new;
  end if;
  -- Escritas legadas continuam limitadas a serviços com preço do catálogo.
  if new.item_type<>'service' or new.service_id is null then raise exception 'Profissionais só podem registrar serviços realizados.' using errcode='42501'; end if;
  select s.name,s.price into service_name,service_price from public.services s where s.org_id=new.org_id and s.id=new.service_id and s.active;
  if service_name is null then raise exception 'Serviço indisponível.' using errcode='23514'; end if;
  new.description:=service_name;new.quantity:=1;new.unit_price:=service_price;new.discount:=0;new.total:=service_price;new.created_by:=auth.uid();new.performed_at:=coalesce(new.performed_at,now());
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION private.professional_attendance_action(target_org uuid, target_appointment uuid, operation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 prof uuid:=private.current_professional_id(target_org);
 unit uuid:=private.professional_customer_branch(target_org);
 a public.appointments%rowtype;
 o public.service_orders%rowtype;
 opened jsonb;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if exists(select 1 from public.appointments x where x.id=target_appointment and x.org_id=target_org and x.branch_id=unit and x.professional_id=prof and x.booking_source='customer' and (x.appointment_group_id is not null or exists(select 1 from public.appointment_holds h where h.confirmed_appointment_id=x.id and h.coupon_id is not null))) then return private.attend_customer_booking(target_org,unit,target_appointment,operation);end if;
 select * into a from public.appointments x where x.org_id=target_org and x.id=target_appointment and x.professional_id=prof and x.branch_id=unit for update;
 if not found then raise exception 'Atendimento não autorizado.' using errcode='42501'; end if;
 if a.appointment_group_id is not null then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='23514'; end if;
 if operation is null or operation not in ('start','finish') then raise exception 'Operação inválida.' using errcode='22023'; end if;
 if a.service_order_id is not null then
  select * into o from public.service_orders x where x.org_id=target_org and x.id=a.service_order_id and x.branch_id=unit and x.assigned_professional_id=prof and x.appointment_id=a.id and x.customer_id is not distinct from a.customer_id for update;
  if not found then raise exception 'Comanda compartilhada ou indisponível.' using errcode='42501'; end if;
  if exists(select 1 from public.appointments x where x.org_id=target_org and x.service_order_id=o.id and x.id<>a.id)
   or exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.professional_id is distinct from prof) then
    raise exception 'Comanda compartilhada: consulte a recepção.' using errcode='23514';
  end if;
  -- Repetição do pedido não recria comanda ou item.
  if operation='start' and a.status='in_progress' and o.status='in_progress' then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
  if operation='finish' and a.status='completed' and o.status in ('awaiting_payment','partially_paid','closed') then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
 end if;
 if operation='start' then
  if a.status not in ('scheduled','confirmed','arrived') or a.service_order_id is not null or a.service_id is null or a.customer_id is null then raise exception 'Agendamento indisponível para início.' using errcode='23514'; end if;
  -- O trigger legado usa preço atual; divergência requer revisão para não cobrar diferente do agendado.
  if not exists(select 1 from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof where s.org_id=target_org and s.id=a.service_id and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null) and s.price=a.price) then raise exception 'Confira o serviço e o preço com a recepção.' using errcode='23514'; end if;
  if exists(select 1 from public.service_order_items i where i.org_id=target_org and i.source_appointment_id=a.id) then raise exception 'Já existe lançamento para este atendimento.' using errcode='23514'; end if;
  opened:=private.start_appointment_service_order(a.id,null,false);
  return jsonb_build_object('id',a.id,'status','in_progress','order_id',opened->>'order_id','order_status',opened->>'status');
 end if;
 if a.status<>'in_progress' or o.id is null or o.status not in ('open','in_progress') then raise exception 'Atendimento indisponível para conclusão.' using errcode='23514'; end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=target_org and p.order_id=o.id) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514'; end if;
 if not exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.source_appointment_id=a.id and i.professional_id=prof) then raise exception 'Serviço do atendimento não encontrado.' using errcode='23514'; end if;
 update public.service_orders set status='awaiting_payment',updated_at=now() where org_id=target_org and id=o.id;
 update public.appointments set status='completed',updated_at=now() where org_id=target_org and id=a.id;
 return jsonb_build_object('id',a.id,'status','completed','order_id',o.id,'order_status','awaiting_payment');
end $function$;
CREATE OR REPLACE FUNCTION private.professional_attendance_action_at_branch(target_org uuid, target_unit uuid, target_appointment uuid, operation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 prof uuid:=private.current_professional_id(target_org);
 unit uuid:=private.professional_selected_branch(target_org,target_unit);
 a public.appointments%rowtype;
 o public.service_orders%rowtype;
 opened jsonb;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if exists(select 1 from public.appointments x where x.id=target_appointment and x.org_id=target_org and x.branch_id=unit and x.professional_id=prof and x.booking_source='customer' and (x.appointment_group_id is not null or exists(select 1 from public.appointment_holds h where h.confirmed_appointment_id=x.id and h.coupon_id is not null))) then return private.attend_customer_booking(target_org,unit,target_appointment,operation);end if;
 select * into a from public.appointments x where x.org_id=target_org and x.id=target_appointment and x.professional_id=prof and x.branch_id=unit for update;
 if not found then raise exception 'Atendimento não autorizado.' using errcode='42501'; end if;
 if a.appointment_group_id is not null then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='23514'; end if;
 if operation is null or operation not in ('start','finish') then raise exception 'Operação inválida.' using errcode='22023'; end if;
 if a.service_order_id is not null then
  select * into o from public.service_orders x where x.org_id=target_org and x.id=a.service_order_id and x.branch_id=unit and x.assigned_professional_id=prof and x.appointment_id=a.id and x.customer_id is not distinct from a.customer_id for update;
  if not found then raise exception 'Comanda compartilhada ou indisponível.' using errcode='42501'; end if;
  if exists(select 1 from public.appointments x where x.org_id=target_org and x.service_order_id=o.id and x.id<>a.id)
   or exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.professional_id is distinct from prof) then
    raise exception 'Comanda compartilhada: consulte a recepção.' using errcode='23514';
  end if;
  -- Repetição do pedido não recria comanda ou item.
  if operation='start' and a.status='in_progress' and o.status='in_progress' then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
  if operation='finish' and a.status='completed' and o.status in ('awaiting_payment','partially_paid','closed') then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
 end if;
 if operation='start' then
  if a.status not in ('scheduled','confirmed','arrived') or a.service_order_id is not null or a.service_id is null or a.customer_id is null then raise exception 'Agendamento indisponível para início.' using errcode='23514'; end if;
  -- O trigger legado usa preço atual; divergência requer revisão para não cobrar diferente do agendado.
  if not exists(select 1 from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof where s.org_id=target_org and s.id=a.service_id and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null) and s.price=a.price) then raise exception 'Confira o serviço e o preço com a recepção.' using errcode='23514'; end if;
  if exists(select 1 from public.service_order_items i where i.org_id=target_org and i.source_appointment_id=a.id) then raise exception 'Já existe lançamento para este atendimento.' using errcode='23514'; end if;
  opened:=private.start_appointment_service_order(a.id,null,false);
  return jsonb_build_object('id',a.id,'status','in_progress','order_id',opened->>'order_id','order_status',opened->>'status');
 end if;
 if a.status<>'in_progress' or o.id is null or o.status not in ('open','in_progress') then raise exception 'Atendimento indisponível para conclusão.' using errcode='23514'; end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=target_org and p.order_id=o.id) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514'; end if;
 if not exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.source_appointment_id=a.id and i.professional_id=prof) then raise exception 'Serviço do atendimento não encontrado.' using errcode='23514'; end if;
 update public.service_orders set status='awaiting_payment',updated_at=now() where org_id=target_org and id=o.id;
 update public.appointments set status='completed',updated_at=now() where org_id=target_org and id=a.id;
 return jsonb_build_object('id',a.id,'status','completed','order_id',o.id,'order_status','awaiting_payment');
end $function$;
CREATE OR REPLACE FUNCTION private.start_appointment_group_service_order(p_appointment_id uuid, p_existing_order_id uuid DEFAULT NULL::uuid, p_force_new boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.appointments%rowtype;g public.appointment_groups%rowtype;v_row record;v_order public.service_orders%rowtype;v_existing uuid;v_distinct integer;v_result jsonb;v_count integer:=0;
begin
 if auth.uid() is null then raise exception 'Autenticação necessária.' using errcode='42501';end if;
 select * into a from public.appointments where id=p_appointment_id;
 if not found then raise exception 'Atendimento indisponível.' using errcode='42501';end if;
 if a.appointment_group_id is null then return private.start_appointment_service_order(p_appointment_id,p_existing_order_id,p_force_new);end if;
 if not private.has_org_role(a.org_id,array['owner','admin','manager','receptionist']) or not private.has_staff_branch_scope(a.org_id,a.branch_id) then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='42501';end if;
 select * into g from public.appointment_groups where org_id=a.org_id and id=a.appointment_group_id for update;
 if not found or g.branch_id is distinct from a.branch_id or g.customer_id is distinct from a.customer_id then raise exception 'Grupo inconsistente.' using errcode='23514';end if;
 if exists(select 1 from private.professional_customer_group_orders m where m.group_id=g.id) then raise exception 'Grupo em atendimento individual pelo App Profissional.' using errcode='23514';end if;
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
end $function$;
