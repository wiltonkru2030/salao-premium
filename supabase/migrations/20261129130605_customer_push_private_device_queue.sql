-- Fila independente da Área da Cliente: vinculada à sessão Auth e à identidade global.
create table private.customer_push_devices(
 id uuid primary key default gen_random_uuid(),auth_user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null references auth.sessions(id) on delete cascade,token text not null unique,
 registered_at timestamptz not null default now(),last_seen_at timestamptz not null default now()
);
create table private.customer_push_deliveries(
 notification_id uuid not null references public.customer_notifications(id) on delete cascade,
 device_id uuid not null references private.customer_push_devices(id) on delete cascade,
 attempts integer not null default 0,lease_id uuid,lease_until timestamptz,sent_at timestamptz,
 primary key(notification_id,device_id)
);
alter table private.customer_push_devices enable row level security;
alter table private.customer_push_deliveries enable row level security;
revoke all on private.customer_push_devices,private.customer_push_deliveries from public,anon,authenticated;
create index customer_push_devices_owner_idx on private.customer_push_devices(auth_user_id,session_id);
create function private.set_customer_push_device(device_token text,enabled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
begin
 if actor is null or sid is null or not exists(select 1 from auth.sessions s where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>now())) then raise exception 'Sessão inválida.' using errcode='42501';end if;
 if enabled is null or device_token is null or length(device_token) not between 20 and 4096 or device_token !~ '^[A-Za-z0-9:_-]+$' then raise exception 'Dispositivo inválido.' using errcode='22023';end if;
 if enabled then
  if not exists(select 1 from public.customer_profiles p where p.auth_user_id=actor and p.birth_date is not null and p.phone_e164 is not null) then raise exception 'Complete seu cadastro.' using errcode='42501';end if;
  if exists(select 1 from private.professional_push_devices d where d.token=device_token) then raise exception 'Dispositivo já associado a outro aplicativo.' using errcode='42501';end if;
  insert into private.customer_push_devices(auth_user_id,session_id,token) values(actor,sid,device_token)
  on conflict(token) do update set last_seen_at=now(),registered_at=case when customer_push_devices.session_id<>sid then now() else customer_push_devices.registered_at end,session_id=sid
  where customer_push_devices.auth_user_id=actor;
  if not found then raise exception 'Dispositivo vinculado a outra conta. Redefina a inscrição.' using errcode='42501';end if;
 else delete from private.customer_push_devices d where d.auth_user_id=actor and d.session_id=sid and d.token=device_token;
 end if;
 return enabled;
end $$;
create function public.set_customer_push_device(device_token text,enabled boolean) returns boolean language sql security invoker set search_path='' as $$select private.set_customer_push_device($1,$2)$$;
revoke all on function private.set_customer_push_device(text,boolean),public.set_customer_push_device(text,boolean) from public,anon,authenticated;
grant execute on function private.set_customer_push_device(text,boolean),public.set_customer_push_device(text,boolean) to authenticated;
-- Revalidação no momento do despacho: sessão, vínculo do salão e preferência continuam ativos.
create function private.customer_push_eligible(n public.customer_notifications,d private.customer_push_devices) returns boolean language sql stable security definer set search_path='' as $$
select n.auth_user_id=d.auth_user_id and n.created_at>=d.registered_at and n.created_at>now()-interval '30 minutes'
 and d.last_seen_at>now()-interval '30 days' and n.read_at is null
 and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=d.session_id and s.user_id=d.auth_user_id and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from public.customer_tenant_memberships m where m.org_id=n.org_id and m.auth_user_id=d.auth_user_id and m.status='active')
 and exists(select 1 from public.customer_account_customers l join public.appointments a on a.org_id=l.org_id and a.customer_id=l.customer_id where a.id=n.appointment_id and l.auth_user_id=d.auth_user_id and l.org_id=n.org_id)
 and exists(select 1 from public.customer_profiles p where p.auth_user_id=d.auth_user_id and coalesce(p.preferences->>'appointmentChanges','true')<>'false')
$$;
revoke all on function private.customer_push_eligible(public.customer_notifications,private.customer_push_devices) from public,anon,authenticated;
create function private.claim_customer_push_deliveries() returns table(notification_id uuid,device_id uuid,lease_id uuid,token text,title text)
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
 when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
 from claimed c join private.customer_push_devices d on d.id=c.device_id join public.customer_notifications n on n.id=c.notification_id;
end $$;
create function public.claim_customer_push_deliveries() returns table(notification_id uuid,device_id uuid,lease_id uuid,token text,title text) language sql security invoker set search_path='' as $$select * from private.claim_customer_push_deliveries()$$;
create function private.finish_customer_push_delivery(target_notification uuid,target_device uuid,target_lease uuid,outcome text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if outcome is null or outcome not in ('sent','retry','invalid') then raise exception 'Resultado inválido.' using errcode='22023';end if;
 if outcome='invalid' then delete from private.customer_push_devices d where d.id=target_device and exists(select 1 from private.customer_push_deliveries q where q.device_id=d.id and q.notification_id=target_notification and q.lease_id=target_lease);
 else update private.customer_push_deliveries q set sent_at=case when outcome='sent' then now() else null end,lease_id=null,lease_until=case when outcome='retry' then now()+interval '2 minutes' else null end where q.notification_id=target_notification and q.device_id=target_device and q.lease_id=target_lease;
 end if;return found;
end $$;
create function public.finish_customer_push_delivery(target_notification uuid,target_device uuid,target_lease uuid,outcome text) returns boolean language sql security invoker set search_path='' as $$select private.finish_customer_push_delivery($1,$2,$3,$4)$$;
revoke all on function private.claim_customer_push_deliveries(),public.claim_customer_push_deliveries(),private.finish_customer_push_delivery(uuid,uuid,uuid,text),public.finish_customer_push_delivery(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.claim_customer_push_deliveries(),public.claim_customer_push_deliveries(),private.finish_customer_push_delivery(uuid,uuid,uuid,text),public.finish_customer_push_delivery(uuid,uuid,uuid,text) to service_role;
