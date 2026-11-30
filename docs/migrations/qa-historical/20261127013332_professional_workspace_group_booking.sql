-- SNAPSHOT HISTÓRICO QA. NÃO EXECUTAR / NÃO COPIAR PARA MIGRATIONS ATIVAS.
-- Operações da unidade do profissional autenticado. A API pública só encaminha
-- os parâmetros; a função privada resolve a identidade antes de acessar dados.
alter table public.professionals add column if not exists can_manage_own_blocks boolean not null default false;
-- Para profissionais sem lotação exclusiva, o administrador pode autorizar unidades adicionais.
alter table public.professionals add column if not exists additional_branch_ids uuid[] not null default '{}';
alter table public.services add column if not exists archived_at timestamptz;
create or replace function private.professional_workspace(target_org uuid, unit uuid, operation text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 p public.professionals%rowtype;
 entity uuid := nullif(payload->>'id','')::uuid;
 result jsonb;
 title text := nullif(btrim(payload->>'name'),'');
 phone_number text := regexp_replace(coalesce(payload->>'phone',''),'[^0-9]','','g');
 description text := btrim(coalesce(payload->>'description',''));
 client_row public.customers%rowtype;
 service_row public.services%rowtype;
 visit public.appointments%rowtype;
 start_time timestamptz;
 end_time timestamptz;
 zone text;
 service_key text;
 first_visit uuid;
 group_key uuid;
begin
 select * into strict p from public.professionals where id=private.current_professional_id(target_org) and org_id=target_org;
 if not exists(select 1 from public.branches b where b.org_id=target_org and b.id=unit and b.active
   and (p.branch_id=b.id or (p.branch_id is null and (b.is_main or b.id=any(p.additional_branch_ids))))) then
   raise exception 'Unidade não autorizada.' using errcode='42501';
 end if;
 select timezone into zone from public.organizations where id=target_org;
 case operation
 when 'directory' then
   return jsonb_build_object('customers',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'phone',c.phone,'description',c.notes,'shared',c.branch_id is null and exists(select 1 from public.branches other where other.org_id=target_org and other.active and other.id<>unit)) order by c.name),'[]')
      from public.customers c where c.org_id=target_org and c.active and (c.branch_id=unit or c.branch_id is null)),
    'catalog',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'category',s.category,'duration_minutes',s.duration_minutes,'price',s.price,'description',s.description,'active',s.active,'shared',s.branch_id is null and exists(select 1 from public.branches other where other.org_id=target_org and other.active and other.id<>unit),
    'linked',exists(select 1 from public.professional_services l where l.org_id=target_org and l.professional_id=p.id and l.service_id=s.id)) order by s.name),'[]') from public.services s where s.org_id=target_org and s.archived_at is null and (s.branch_id=unit or s.branch_id is null)));
 when 'save_customer','remove_customer' then
   if operation='save_customer' and (title is null or length(title)>160 or length(phone_number) not between 10 and 15 or length(description)>4000) then
     raise exception 'Confira nome, WhatsApp e descrição.' using errcode='22023';
   end if;
   if entity is null and operation='save_customer' then
     insert into public.customers(org_id,branch_id,name,phone,notes) values(target_org,unit,title,phone_number,description) returning id into entity;
   else
     update public.customers set name=case when operation='save_customer' then title else name end,
       phone=case when operation='save_customer' then phone_number else phone end,notes=case when operation='save_customer' then description else notes end, active=operation='save_customer'
       where id=entity and org_id=target_org and (branch_id=unit or (branch_id is null and not exists(select 1 from public.branches other where other.org_id=target_org and other.active and other.id<>unit))) and active;
     if not found then raise exception 'Cliente indisponível para alteração nesta unidade.'; end if;
   end if;
 when 'history' then
   return (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'starts_at',a.starts_at,'ends_at',a.ends_at,'service_name',a.service_name,'status',a.status,'notes',a.notes,'service_order_id',a.service_order_id,'unit',b.name) order by a.starts_at desc),'[]')
    from public.appointments a join public.branches b on b.id=unit and b.org_id=target_org where a.org_id=target_org and a.professional_id=p.id and a.customer_id=entity and coalesce(a.branch_id,p.branch_id)=unit);
 when 'save_service','remove_service','link','unlink' then
   if operation='save_service' then
     if title is null or length(title)>160 or length(description)>4000 or coalesce((payload->>'duration_minutes')::integer,0) not between 1 and 1440
        or coalesce((payload->>'price')::numeric,-1) not between 0 and 9999999 then raise exception 'Confira nome, duração e preço.'; end if;
     if entity is null then
       insert into public.services(org_id,branch_id,name,description,category,duration_minutes,price,active)
        values(target_org,unit,title,description,payload->>'category',(payload->>'duration_minutes')::integer,(payload->>'price')::numeric,(payload->>'active')::boolean) returning id into entity;
     else
       update public.services set name=title,description=payload->>'description',category=payload->>'category',duration_minutes=(payload->>'duration_minutes')::integer,price=(payload->>'price')::numeric,active=(payload->>'active')::boolean
        where id=entity and org_id=target_org and (branch_id=unit or (branch_id is null and not exists(select 1 from public.branches other where other.org_id=target_org and other.active and other.id<>unit)));
       if not found then raise exception 'Serviço indisponível para alteração nesta unidade.'; end if;
     end if;
   elsif operation='remove_service' then
     update public.services set active=false,archived_at=now() where id=entity and org_id=target_org and (branch_id=unit or (branch_id is null and not exists(select 1 from public.branches other where other.org_id=target_org and other.active and other.id<>unit)));
     if not found then raise exception 'Serviço indisponível para exclusão.'; end if;
   end if;
   if operation in ('link','unlink') or (operation='save_service' and payload ? 'linked') then
     perform 1 from public.services where id=entity and org_id=target_org and (branch_id=unit or branch_id is null) for share;
     if not found then raise exception 'Serviço fora do catálogo.'; end if;
     if operation='link' or (operation='save_service' and (payload->>'linked')::boolean) then
       insert into public.professional_services(org_id,professional_id,service_id) values(target_org,p.id,entity) on conflict do nothing;
     else
       delete from public.professional_services where org_id=target_org and professional_id=p.id and service_id=entity;
     end if;
   end if;
 when 'book' then
   select * into strict client_row from public.customers where id=(payload->>'customer')::uuid and org_id=target_org and active and (branch_id is null or branch_id=unit) for share;
   start_time:=(payload->>'start')::timestamp at time zone zone;
   if start_time is null or not isfinite(start_time) or start_time<=now() or coalesce(jsonb_array_length(payload->'services'),0) not between 1 and 20 then raise exception 'Escolha serviços e um horário futuro.'; end if;
   -- Uma transação para serviços consecutivos: preço/duração individuais preservam a comissão de cada item.
   if jsonb_array_length(payload->'services')>1 then
     insert into public.appointment_groups(org_id,branch_id,customer_id,status,created_by) values(target_org,unit,client_row.id,'scheduled',auth.uid()) returning id into group_key;
   end if;
   for service_key in select jsonb_array_elements_text(payload->'services') loop
     select s.* into strict service_row from public.services s join public.professional_services l on l.service_id=s.id and l.org_id=s.org_id
       where s.id=service_key::uuid and s.org_id=target_org and (s.branch_id=unit or s.branch_id is null) and s.active and l.professional_id=p.id for share;
     end_time:=start_time+make_interval(mins=>service_row.duration_minutes);
     insert into public.appointments(org_id,branch_id,professional_id,customer_id,service_id,professional_name,customer_name,customer_phone,service_name,price,starts_at,ends_at,booking_source,created_by,appointment_group_id)
       values(target_org,unit,p.id,client_row.id,service_row.id,p.name,client_row.name,client_row.phone,service_row.name,service_row.price,start_time,end_time,'professional',auth.uid(),group_key) returning id into entity;
     first_visit:=coalesce(first_visit,entity); start_time:=end_time;
   end loop;
   return (select jsonb_build_object('id',a.id,'starts_at',a.starts_at) from public.appointments a where a.id=first_visit);
 when 'note','finish' then
   update public.appointments set notes=description,status=case when operation='finish' then 'completed' else status end,
      completed_at=case when operation='finish' then now() else completed_at end
    where org_id=target_org and professional_id=p.id and coalesce(branch_id,p.branch_id)=unit and id=entity and status='in_progress' and length(description)<=4000;
   if not found then raise exception 'O atendimento não está em andamento.'; end if;
 when 'orders' then
   return (select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at desc),'[]') from (
     select o.id,o.order_number,o.status,o.total,o.discount,o.assigned_professional_id,o.customer_id,o.appointment_id,o.created_at,
       c.name as customer_name,b.name as unit_name,
       (select coalesce(sum(pay.amount),0) from public.service_order_payments pay where pay.org_id=target_org and pay.order_id=o.id and pay.status='confirmed') as received
     from public.service_orders o join public.branches b on b.id=unit left join public.customers c on c.id=o.customer_id and c.org_id=target_org
     where o.org_id=target_org and o.branch_id=unit and (o.assigned_professional_id=p.id or exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.professional_id=p.id))
   ) v);
 when 'statement' then
   return jsonb_build_object('commissions',(select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at desc),'[]') from (
     select c.id,c.base_amount,c.amount,c.rate,c.status,c.created_at,c.paid_at,i.description,o.order_number
     from public.commissions c left join public.service_order_items i on i.id=c.service_order_item_id and i.org_id=target_org
     left join public.service_orders o on o.id=i.order_id and o.org_id=target_org
     left join public.appointments a on a.id=c.appointment_id and a.org_id=target_org
     left join public.sales sale on sale.id=c.sale_id and sale.org_id=target_org
     where c.org_id=target_org and c.professional_id=p.id and coalesce(o.branch_id,a.branch_id,sale.branch_id,p.branch_id)=unit
   ) v),'payouts',(select coalesce(jsonb_agg(jsonb_build_object('id',cp.id,'amount',cp.amount,'payment_method',cp.payment_method,'notes',cp.notes,'paid_at',cp.paid_at) order by cp.paid_at desc),'[]')
   from public.commission_payouts cp where cp.org_id=target_org and cp.professional_id=p.id and coalesce(cp.branch_id,p.branch_id)=unit));
 when 'hours' then
   return (select coalesce(jsonb_agg(jsonb_build_object('weekday',h.weekday,'start',h.starts_at,'end',h.ends_at) order by h.weekday,h.starts_at),'[]') from public.professional_working_hours h where h.org_id=target_org and h.professional_id=p.id and h.active);
 when 'blocks' then
   return (select coalesce(jsonb_agg(to_jsonb(x) order by x.starts_at),'[]') from (
     select id,starts_at,ends_at,reason,(p.can_manage_own_blocks and professional_id=p.id and branch_id=unit) as editable from public.appointment_blocks
     where org_id=target_org and (branch_id=unit or branch_id is null) and (professional_id=p.id or professional_id is null)
     union all select id,starts_at,ends_at,reason,false from public.professional_time_off where org_id=target_org and professional_id=p.id
   ) x where x.starts_at<((payload->>'until')::date at time zone zone) and x.ends_at>((payload->>'from')::date at time zone zone));
 when 'save_block','remove_block' then
   if not p.can_manage_own_blocks then raise exception 'Bloqueios não autorizados.' using errcode='42501'; end if;
   perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||p.id::text,0));
   if operation='remove_block' then
     delete from public.appointment_blocks where org_id=target_org and professional_id=p.id and branch_id=unit and id=entity;
     if not found then raise exception 'Bloqueio indisponível.'; end if;
   else
     start_time:=(payload->>'start')::timestamp at time zone zone; end_time:=(payload->>'end')::timestamp at time zone zone;
     if title is null or not isfinite(start_time) or not isfinite(end_time) or end_time<=start_time then raise exception 'Informe o período e o motivo.'; end if;
     select * into visit from public.appointments where org_id=target_org and professional_id=p.id and status not in ('cancelled','no_show') and starts_at<end_time and ends_at>start_time limit 1;
     if found then raise exception 'Existe atendimento às %.',to_char(visit.starts_at at time zone zone,'HH24:MI'); end if;
     if exists(select 1 from public.appointment_holds where org_id=target_org and professional_id=p.id and status='active' and expires_at>now() and starts_at<end_time and ends_at>start_time) then raise exception 'O período tem uma pré-reserva.'; end if;
     if entity is null then insert into public.appointment_blocks(org_id,professional_id,branch_id,starts_at,ends_at,reason,created_by)
       values(target_org,p.id,unit,start_time,end_time,title,auth.uid()) returning id into entity;
     else update public.appointment_blocks set starts_at=start_time,ends_at=end_time,reason=title where org_id=target_org and professional_id=p.id and branch_id=unit and id=entity;
       if not found then raise exception 'Bloqueio indisponível.'; end if;
     end if;
   end if;
 else raise exception 'Operação inválida.' using errcode='22023';
 end case;
 return jsonb_build_object('id',entity);
end;
$$;
create or replace function public.professional_workspace(target_org uuid, unit uuid, operation text, payload jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$ select private.professional_workspace(target_org,unit,operation,payload) $$;
revoke all on function private.professional_workspace(uuid,uuid,text,jsonb),public.professional_workspace(uuid,uuid,text,jsonb) from public,anon;
grant execute on function private.professional_workspace(uuid,uuid,text,jsonb),public.professional_workspace(uuid,uuid,text,jsonb) to authenticated;

