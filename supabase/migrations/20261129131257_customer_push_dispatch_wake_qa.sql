-- Revalidação de titularidade e lease imediatamente antes do envio externo.
create function private.get_customer_push_title(target_notification uuid,target_device uuid,target_lease uuid) returns text
language sql stable security definer set search_path='' as $$
select case n.kind when 'appointment_created' then 'Novo agendamento' when 'appointment_confirmed' then 'Seu horário foi confirmado' when 'appointment_cancelled' then 'Seu agendamento foi cancelado' when 'appointment_rescheduled' then 'Seu horário foi alterado' when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
from private.customer_push_deliveries q join public.customer_notifications n on n.id=q.notification_id join private.customer_push_devices d on d.id=q.device_id
where q.notification_id=target_notification and q.device_id=target_device and q.lease_id=target_lease and q.lease_until>now() and q.sent_at is null and private.customer_push_eligible(n,d)
$$;
create function public.get_customer_push_title(target_notification uuid,target_device uuid,target_lease uuid) returns text language sql security invoker set search_path='' as $$select private.get_customer_push_title($1,$2,$3)$$;
revoke all on function private.get_customer_push_title(uuid,uuid,uuid),public.get_customer_push_title(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.get_customer_push_title(uuid,uuid,uuid),public.get_customer_push_title(uuid,uuid,uuid) to service_role;
-- Exclusivo QA: o cron existente passa a detectar as duas filas, sem enviar credenciais na requisição.
create or replace function private.wake_professional_dispatch_qa()
returns boolean language plpgsql security definer set search_path='' as $$
declare v_ticket uuid;
begin
 if not pg_try_advisory_xact_lock(719836402) then return false; end if;
 delete from private.professional_dispatch_wake_tickets where expires_at<clock_timestamp()-interval '10 minutes';
 if exists(select 1 from private.professional_dispatch_wake_tickets where created_at>clock_timestamp()-interval '25 seconds') then return false; end if;
 if not exists(
 select 1 from private.professional_notifications n join private.professional_push_devices d on d.org_id=n.org_id and d.professional_id=n.professional_id
 left join private.professional_push_deliveries q on q.notification_id=n.id and q.device_id=d.id
 where n.created_at>=d.registered_at and n.created_at>now()-interval '30 minutes' and n.read_at is null and d.last_seen_at>now()-interval '30 days'
 and (q.notification_id is null or(q.sent_at is null and q.attempts<3 and (q.lease_until is null or q.lease_until<now())))
 ) and not exists(
 select 1 from public.appointments a join private.professional_push_devices d on d.org_id=a.org_id and d.professional_id=a.professional_id
 where a.status in ('scheduled','confirmed') and a.starts_at>now() and a.starts_at<=now()+interval '1 hour'
 and d.last_seen_at>now()-interval '30 days'
 and not exists(select 1 from private.professional_notifications n where n.org_id=a.org_id and n.professional_id=a.professional_id and n.dedupe_key='reminder:'||a.id::text||':'||extract(epoch from a.starts_at)::text)
 ) and not exists(select 1 from public.customer_notifications n join private.customer_push_devices d on d.auth_user_id=n.auth_user_id left join private.customer_push_deliveries q on q.notification_id=n.id and q.device_id=d.id where private.customer_push_eligible(n,d) and (q.notification_id is null or (q.sent_at is null and q.attempts<3 and (q.lease_until is null or q.lease_until<now())))) then return false; end if;
 insert into private.professional_dispatch_wake_tickets default values returning ticket into v_ticket;
 perform net.http_post(url:='https://eaiutjqvyesboldcznyr.supabase.co/functions/v1/dispatch-professional-push',body:=jsonb_build_object('mode','send','wake_ticket',v_ticket),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=30000);
 return true;
end $$;
revoke all on function private.wake_professional_dispatch_qa() from public,anon,authenticated,service_role;
