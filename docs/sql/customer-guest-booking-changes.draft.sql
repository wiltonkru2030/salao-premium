-- QA: reutiliza as RPCs existentes de alteração, acrescentando APENAS o vínculo de reserva específica.
-- Mantém validade, duração, isolamento, conflito, comanda, status, bloqueios e revalidação do expediente.
CREATE OR REPLACE FUNCTION private.get_my_customer_appointment_change_options()
 RETURNS TABLE(appointment_id uuid, can_cancel boolean, can_reschedule boolean, timezone text, can_confirm boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select a.id,true,(
   a.branch_id is not null and a.professional_id is not null and a.service_id is not null
   and exists(select 1 from public.services s where s.org_id=a.org_id and s.id=a.service_id and s.active
      and a.ends_at-a.starts_at=make_interval(mins=>s.duration_minutes))
 ),o.timezone,a.status='scheduled'
 from public.appointments a
 join public.customers c on c.org_id=a.org_id and c.id=a.customer_id and c.active
 join public.organizations o on o.id=a.org_id
 where (select auth.uid()) is not null and (
 exists(select 1 from public.customer_account_customers l join public.customer_tenant_memberships m
 on m.org_id=l.org_id and m.auth_user_id=l.auth_user_id and m.status='active'
 where l.org_id=a.org_id and l.customer_id=a.customer_id and l.auth_user_id=(select auth.uid()))
 or exists(select 1 from private.customer_guest_bookings g where g.appointment_id=a.id and g.booked_by=(select auth.uid())
 and not exists(select 1 from public.customer_tenant_memberships m where m.org_id=a.org_id and m.auth_user_id=g.booked_by and m.status='suspended'))
 ) and a.status in ('scheduled','confirmed') and a.starts_at>now()
 and a.service_order_id is null and a.appointment_group_id is null
 and not exists(select 1 from public.service_orders x where x.org_id=a.org_id and x.appointment_id=a.id)
$function$;
CREATE OR REPLACE FUNCTION private.change_my_customer_appointment(p_appointment_id uuid, p_action text, p_expected_start timestamp with time zone, p_new_start timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  a public.appointments%rowtype;
  v_timezone text;
begin
  if v_user is null then raise exception 'Entre na sua conta.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('confirm','cancel','reschedule') then raise exception 'Operação inválida.' using errcode='22023'; end if;
  select ap.* into a from public.appointments ap
  join public.customers c on c.org_id=ap.org_id and c.id=ap.customer_id and c.active
  where ap.id=p_appointment_id and (
    exists(select 1 from public.customer_account_customers l join public.customer_tenant_memberships m
      on m.org_id=l.org_id and m.auth_user_id=l.auth_user_id and m.status='active'
      where l.org_id=ap.org_id and l.customer_id=ap.customer_id and l.auth_user_id=v_user)
    or exists(select 1 from private.customer_guest_bookings g where g.appointment_id=ap.id and g.booked_by=v_user
      and not exists(select 1 from public.customer_tenant_memberships m where m.org_id=ap.org_id and m.auth_user_id=v_user and m.status='suspended'))
  ) for update of ap;
  if not found then raise exception 'Agendamento indisponível para esta conta.' using errcode='42501'; end if;
  if a.status='cancelled' and p_action='cancel' then return a.id; end if;
  if a.status not in ('scheduled','confirmed') or a.starts_at<=clock_timestamp() then raise exception 'Entre em contato com o salão para alterar este atendimento.' using errcode='22023'; end if;
  if a.service_order_id is not null or a.appointment_group_id is not null or exists(select 1 from public.service_orders o where o.org_id=a.org_id and o.appointment_id=a.id) then raise exception 'Este atendimento deve ser alterado pelo salão.' using errcode='22023'; end if;
  if p_action='reschedule' and a.starts_at=p_new_start and a.status='scheduled' then return a.id; end if;
  if a.starts_at is distinct from p_expected_start then raise exception 'O agendamento mudou. Atualize a lista.' using errcode='40001'; end if;
  if p_action='confirm' then
    if a.status='confirmed' then return a.id;end if;
    update public.appointments set status='confirmed' where id=a.id and org_id=a.org_id;
  elsif p_action='cancel' then
    update public.appointments set status='cancelled',cancelled_at=now() where id=a.id and org_id=a.org_id;
  else
    if p_new_start is null or not isfinite(p_new_start) or p_new_start<=clock_timestamp() or a.branch_id is null or a.professional_id is null then raise exception 'Escolha um horário futuro válido.' using errcode='22023'; end if;
    if not exists(select 1 from public.professionals p where p.id=a.professional_id and p.org_id=a.org_id and p.active) then raise exception 'O profissional não está disponível.' using errcode='22023'; end if;
    -- A confirmação reconsulta a disponibilidade e exige a duração original do catálogo.
    select timezone into v_timezone from public.organizations where id=a.org_id;
    if not exists(select 1 from private.get_my_customer_reschedule_slots(a.id,(p_new_start at time zone v_timezone)::date) x where x.starts_at=p_new_start) then raise exception 'O horário não está mais disponível.' using errcode='23P01'; end if;
    if exists(select 1 from public.appointments x join public.customer_account_customers l on l.org_id=x.org_id and l.customer_id=x.customer_id where l.auth_user_id=v_user and x.id<>a.id and x.status not in ('cancelled','no_show') and x.starts_at<p_new_start+(a.ends_at-a.starts_at) and x.ends_at>p_new_start) then raise exception 'Você já possui atendimento neste horário.' using errcode='23P01';end if;
    -- O gatilho existente valida expediente, bloqueios, reservas e concorrência.
    update public.appointments set starts_at=p_new_start,ends_at=p_new_start+(a.ends_at-a.starts_at),status='scheduled' where id=a.id and org_id=a.org_id;
  end if;
  return a.id;
end;
$function$;
-- Notificações ao responsável da reserva, nunca ao telefone informado como identidade.
create function private.notify_guest_booking_changes() returns trigger
language plpgsql security definer set search_path=''
as $$
declare k text; t text; b text;
begin
 if new.status is distinct from old.status then
  k:=case new.status when 'confirmed' then 'appointment_confirmed' when 'cancelled' then 'appointment_cancelled' when 'completed' then 'appointment_completed' else 'appointment_updated' end;
  t:=case new.status when 'confirmed' then 'Agendamento confirmado' when 'cancelled' then 'Agendamento cancelado' when 'completed' then 'Atendimento concluído' else 'Agendamento atualizado' end;
 elsif new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at or new.professional_id is distinct from old.professional_id or new.branch_id is distinct from old.branch_id then
  k:='appointment_rescheduled';t:='Agendamento alterado';
 else return new;end if;
 b:='O atendimento que você marcou para outra pessoa foi atualizado. Consulte Agendamentos.';
 insert into public.customer_notifications(auth_user_id,org_id,appointment_id,kind,title,body)
 select g.booked_by,new.org_id,new.id,k,t,b from private.customer_guest_bookings g
 where g.appointment_id=new.id
 and not exists(select 1 from public.customer_tenant_memberships m where m.org_id=new.org_id and m.auth_user_id=g.booked_by and m.status='suspended')
 and not exists(select 1 from public.customer_account_customers l join public.customer_tenant_memberships m on m.org_id=l.org_id and m.auth_user_id=l.auth_user_id and m.status='active' where l.org_id=new.org_id and l.customer_id=new.customer_id and l.auth_user_id=g.booked_by);
 return new;
end;$$;
revoke all on function private.notify_guest_booking_changes() from public,anon,authenticated;
create trigger guest_booking_update_notification after update of status,starts_at,ends_at,professional_id,branch_id on public.appointments
for each row execute function private.notify_guest_booking_changes();
