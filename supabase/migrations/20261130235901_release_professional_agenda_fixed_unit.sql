-- Liberação de agenda individual: exige unidade fixa ativa e impede referência histórica de outra filial.
CREATE OR REPLACE FUNCTION private.create_own_appointment(target_org uuid, reference_appointment uuid, target_service uuid, local_start timestamp without time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  professional uuid := private.current_professional_id(target_org);
  reference public.appointments%rowtype;
  target_branch uuid;
  customer public.customers%rowtype;
  service public.services%rowtype;
  salon_timezone text;
  starts timestamptz;
  new_id uuid;
begin
  if professional is null then
    raise exception 'Acesso profissional indisponível.' using errcode = '42501';
  end if;
  select * into reference from public.appointments
    where org_id = target_org and id = reference_appointment and professional_id = professional
      and customer_id is not null;
  if not found then
    raise exception 'Cliente ou unidade indisponível para este profissional.' using errcode = '42501';
  end if;
  select coalesce(reference.branch_id,p.branch_id) into target_branch
  from public.professionals p where p.org_id=target_org and p.id=professional;
  if target_branch is null or not exists(select 1 from public.professionals p join public.branches b on b.id=p.branch_id and b.org_id=p.org_id and b.active where p.id=professional and p.org_id=target_org and b.id=target_branch) then
    raise exception 'O atendimento precisa estar vinculado a uma unidade.' using errcode = '23514';
  end if;
  select * into customer from public.customers
    where org_id = target_org and id = reference.customer_id and active
      and (branch_id is null or branch_id = target_branch);
  if not found then
    raise exception 'Cliente indisponível nesta unidade.' using errcode = '23514';
  end if;
  select s.* into service from public.services s
    join public.professional_services link on link.org_id = s.org_id and link.service_id = s.id
    where s.org_id = target_org and s.id = target_service and s.active
      and (s.branch_id is null or s.branch_id = target_branch)
      and link.professional_id = professional;
  if not found then
    raise exception 'Serviço não habilitado para este profissional e unidade.' using errcode = '23514';
  end if;
  select timezone into salon_timezone from public.organizations where id = target_org;
  starts := local_start at time zone salon_timezone;
  if starts is null or not isfinite(starts) or starts <= now()
    or (starts at time zone salon_timezone) is distinct from local_start then
    raise exception 'Escolha um horário futuro válido no fuso do salão.' using errcode = '22023';
  end if;
  insert into public.appointments (
    org_id,branch_id,customer_id,professional_id,service_id,customer_name,
    customer_phone,service_name,professional_name,starts_at,ends_at,price,booking_source,created_by
  )
  select target_org,target_branch,customer.id,professional,service.id,customer.name,customer.phone,
    service.name,p.name,starts,starts+make_interval(mins=>service.duration_minutes),service.price,'professional',auth.uid()
  from public.professionals p where p.org_id=target_org and p.id=professional
  returning id into new_id;
  return jsonb_build_object('id',new_id,'starts_at',starts);
end;
$function$;
CREATE OR REPLACE FUNCTION private.reschedule_own_appointment(target_org uuid, target_appointment uuid, expected_start timestamp with time zone, new_local_start timestamp without time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  professional uuid := private.current_professional_id(target_org);
  salon_timezone text;
  new_start timestamptz;
  saved record;
begin
  if professional is null then
    raise exception 'Acesso profissional indisponível.' using errcode = '42501';
  end if;
  select timezone into salon_timezone from public.organizations where id = target_org;
  new_start := new_local_start at time zone salon_timezone;
  if new_start is null or not isfinite(new_start) or new_start <= now()
     or (new_start at time zone salon_timezone) is distinct from new_local_start then
    raise exception 'Escolha um horário futuro válido no fuso do salão.' using errcode = '22023';
  end if;
  update public.appointments a
  set starts_at = new_start, ends_at = new_start + (a.ends_at - a.starts_at)
  where a.org_id = target_org and a.id = target_appointment and a.professional_id = professional
    and a.starts_at = expected_start and a.branch_id is not null
    and exists(select 1 from public.professionals p join public.branches b on b.id=p.branch_id and b.org_id=p.org_id and b.active where p.id=professional and p.org_id=target_org and b.id=a.branch_id)
    and a.appointment_group_id is null and a.service_order_id is null
    and a.status in ('scheduled', 'confirmed')
  returning a.id, a.starts_at, a.ends_at into saved;
  if not found then
    raise exception 'O agendamento mudou ou não está disponível para reagendamento.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', saved.id, 'starts_at', saved.starts_at, 'ends_at', saved.ends_at);
end;
$function$;
CREATE OR REPLACE FUNCTION private.set_own_appointment_status(target_org uuid, target_appointment uuid, next_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  professional uuid := private.current_professional_id(target_org);
  saved record;
begin
  if professional is null then
    raise exception 'Acesso profissional indisponível.' using errcode = '42501';
  end if;
  if next_status is null or next_status not in ('confirmed', 'cancelled') then
    raise exception 'Situação inválida para esta ação.' using errcode = '22023';
  end if;

  update public.appointments
  set status = next_status,
      cancelled_at = case when next_status = 'cancelled' then now() else cancelled_at end
  where org_id = target_org and id = target_appointment and professional_id = professional
    and exists(select 1 from public.professionals p join public.branches b on b.id=p.branch_id and b.org_id=p.org_id and b.active where p.id=professional and p.org_id=target_org and b.id=appointments.branch_id)
    and appointment_group_id is null and service_order_id is null
    and (status = 'scheduled' or (status = 'confirmed' and next_status = 'cancelled'))
  returning id, status into saved;

  if not found then
    raise exception 'O agendamento não está disponível para esta alteração.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', saved.id, 'status', saved.status);
end;
$function$;
