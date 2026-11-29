-- Lembrete de uma hora por identidade, atendimento e horário; não repetir após reinício do cron.
alter table public.customer_notifications add column reminder_starts_at timestamptz;
alter table public.customer_notifications drop constraint customer_notifications_kind;
alter table public.customer_notifications add constraint customer_notifications_kind check(kind in ('appointment_created','appointment_confirmed','appointment_cancelled','appointment_completed','appointment_rescheduled','appointment_updated','appointment_reminder'));
alter table public.customer_notifications add constraint customer_reminder_has_start check ((kind='appointment_reminder')=(reminder_starts_at is not null));
create unique index customer_reminder_once_idx on public.customer_notifications(auth_user_id,appointment_id,reminder_starts_at) where kind='appointment_reminder';
create index customer_unread_count_idx on public.customer_notifications(auth_user_id) where read_at is null;
create function private.generate_customer_appointment_reminders() returns integer language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
 insert into public.customer_notifications(auth_user_id,org_id,appointment_id,kind,title,body,reminder_starts_at)
 select l.auth_user_id,a.org_id,a.id,'appointment_reminder','Seu atendimento está próximo','Seu atendimento está previsto para a próxima hora. Consulte o horário em Agendamentos.',a.starts_at
 from public.appointments a join public.customer_account_customers l on l.org_id=a.org_id and l.customer_id=a.customer_id
 join public.customer_tenant_memberships m on m.org_id=l.org_id and m.auth_user_id=l.auth_user_id and m.status='active'
 join public.customer_profiles p on p.auth_user_id=l.auth_user_id join auth.users u on u.id=l.auth_user_id
 where a.status in ('scheduled','confirmed') and a.starts_at>now() and a.starts_at<=now()+interval '1 hour'
 and (u.banned_until is null or u.banned_until<now()) and coalesce(p.preferences->>'reminders','true')<>'false'
 and not exists(select 1 from public.customer_notifications n where n.auth_user_id=l.auth_user_id and n.appointment_id=a.id and n.kind='appointment_reminder' and n.reminder_starts_at=a.starts_at)
 order by a.starts_at,a.id,l.auth_user_id limit 200
 on conflict(auth_user_id,appointment_id,reminder_starts_at) where kind='appointment_reminder' do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;
revoke all on function private.generate_customer_appointment_reminders() from public,anon,authenticated,service_role;
create or replace function private.customer_push_eligible(n public.customer_notifications,d private.customer_push_devices) returns boolean language sql stable security definer set search_path='' as $$
select n.auth_user_id=d.auth_user_id and n.created_at>=d.registered_at and n.created_at>now()-interval '30 minutes'
 and d.last_seen_at>now()-interval '30 days' and n.read_at is null
 and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=d.session_id and s.user_id=d.auth_user_id and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from public.customer_tenant_memberships m where m.org_id=n.org_id and m.auth_user_id=d.auth_user_id and m.status='active')
 and exists(select 1 from public.customer_account_customers l join public.appointments a on a.org_id=l.org_id and a.customer_id=l.customer_id where a.id=n.appointment_id and l.auth_user_id=d.auth_user_id and l.org_id=n.org_id)
 and (n.kind<>'appointment_reminder' or exists(select 1 from public.appointments a where a.id=n.appointment_id and a.org_id=n.org_id and a.starts_at=n.reminder_starts_at and a.starts_at>now() and a.status in ('scheduled','confirmed')))
 and exists(select 1 from public.customer_profiles p where p.auth_user_id=d.auth_user_id and case when n.kind='appointment_reminder' then coalesce(p.preferences->>'reminders','true')<>'false' else coalesce(p.preferences->>'appointmentChanges','true')<>'false' end)
$$;
revoke all on function private.customer_push_eligible(public.customer_notifications,private.customer_push_devices) from public,anon,authenticated;

create or replace function private.claim_customer_push_deliveries() returns table(notification_id uuid,device_id uuid,lease_id uuid,token text,title text)
language plpgsql security definer set search_path='' as $$
begin
 insert into private.customer_push_deliveries(notification_id,device_id)
 select n.id,d.id from public.customer_notifications n join private.customer_push_devices d on d.auth_user_id=n.auth_user_id
 where n.created_at>now()-interval '30 minutes' and private.customer_push_eligible(n,d) on conflict do nothing;
 return query with candidates as (
 select q.notification_id,q.device_id from private.customer_push_deliveries q join public.customer_notifications n on n.id=q.notification_id join private.customer_push_devices d on d.id=q.device_id
 where q.sent_at is null and q.attempts<3 and (q.lease_until is null or q.lease_until<now()) and private.customer_push_eligible(n,d)
 order by n.created_at,q.notification_id limit 24 for update of q skip locked
 ), claimed as (
 update private.customer_push_deliveries q set attempts=q.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '2 minutes'
 from candidates c where q.notification_id=c.notification_id and q.device_id=c.device_id returning q.notification_id,q.device_id,q.lease_id
 )
 select c.notification_id,c.device_id,c.lease_id,d.token,case n.kind
 when 'appointment_created' then 'Novo agendamento' when 'appointment_confirmed' then 'Seu horário foi confirmado'
 when 'appointment_cancelled' then 'Seu agendamento foi cancelado' when 'appointment_rescheduled' then 'Seu horário foi alterado'
 when 'appointment_reminder' then 'Seu atendimento está próximo' when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
 from claimed c join private.customer_push_devices d on d.id=c.device_id join public.customer_notifications n on n.id=c.notification_id;
end $$;

create or replace function private.get_customer_push_title(target_notification uuid,target_device uuid,target_lease uuid) returns text
language sql stable security definer set search_path='' as $$
select case n.kind when 'appointment_created' then 'Novo agendamento' when 'appointment_confirmed' then 'Seu horário foi confirmado' when 'appointment_cancelled' then 'Seu agendamento foi cancelado' when 'appointment_rescheduled' then 'Seu horário foi alterado' when 'appointment_reminder' then 'Seu atendimento está próximo' when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
from private.customer_push_deliveries q join public.customer_notifications n on n.id=q.notification_id join private.customer_push_devices d on d.id=q.device_id
where q.notification_id=target_notification and q.device_id=target_device and q.lease_id=target_lease and q.lease_until>now() and q.sent_at is null and private.customer_push_eligible(n,d)
$$;

-- Cron QA: também gera avisos internos sem aparelho inscrito.
create or replace function private.wake_professional_dispatch_qa()
returns boolean language plpgsql security definer set search_path='' as $$
declare v_ticket uuid;
begin
 if not pg_try_advisory_xact_lock(719836402) then return false; end if;
 perform private.generate_customer_appointment_reminders();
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
