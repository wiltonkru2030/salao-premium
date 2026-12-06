-- Fundação aditiva do PIN: não modifica dados existentes, Auth ou gatilhos operacionais.
-- Gateway continua desabilitado até a fase de provisionamento e revisão de segurança.

-- Origem: customer-pin-attempt-budget
-- Rascunho QA: orçamento de tentativas do acesso cliente, sem publicar RPC ou credenciais.
-- O servidor confiável fornece identificadores HMAC de 32 bytes, nunca telefone ou IP em claro.
create schema customer_access_private;
revoke all on schema customer_access_private from public, anon, authenticated, service_role;

create table customer_access_private.attempt_windows (
 scope text not null check (scope in ('account','device','origin')),
 subject_digest bytea not null check (octet_length(subject_digest)=32),
 window_started_at timestamptz not null,
 attempts integer not null check (attempts between 1 and 31),
 primary key (scope,subject_digest)
);
alter table customer_access_private.attempt_windows enable row level security;
revoke all on table customer_access_private.attempt_windows from public, anon, authenticated, service_role;

-- Reserva uma tentativa antes de qualquer verificação de credencial.
-- UPSERT serializa concorrência; ordem fixa evita inversão de locks.
-- Somente o proprietário do objeto pode executar. A futura integração de servidor
-- requer revisão de privilégios e origem confiável; não expor na API pública.
create function customer_access_private.reserve_attempt(
 p_account bytea, p_device bytea, p_origin bytea
) returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
 v_now timestamptz := statement_timestamp();
 v_scope text;
 v_digest bytea;
 v_limit integer;
 v_count integer;
 v_allowed boolean := true;
begin
 if p_account is null or p_device is null or p_origin is null
 or octet_length(p_account)<>32 or octet_length(p_device)<>32 or octet_length(p_origin)<>32 then
  return false;
 end if;
 for v_scope,v_digest,v_limit in
  select * from (values ('account',p_account,5),('device',p_device,5),('origin',p_origin,30)) s(scope,digest,lim) order by scope
 loop
  insert into customer_access_private.attempt_windows as w(scope,subject_digest,window_started_at,attempts)
  values(v_scope,v_digest,v_now,1)
  on conflict(scope,subject_digest) do update set
   attempts=case when w.window_started_at <= v_now - interval '15 minutes' then 1 else least(w.attempts+1,31) end,
   window_started_at=case when w.window_started_at <= v_now - interval '15 minutes' then v_now else w.window_started_at end
  returning attempts into v_count;
  if v_count>v_limit then v_allowed:=false; end if;
 end loop;
 return v_allowed;
end;
$$;
revoke all on function customer_access_private.reserve_attempt(bytea,bytea,bytea) from public, anon, authenticated, service_role;
comment on function customer_access_private.reserve_attempt(bytea,bytea,bytea) is 'Reserva orçamento de tentativas em janela de 15 minutos; não autentica nem concede sessão.';


-- Origem: customer-pin-activation
-- Rascunho QA. Depende de customer-pin-attempt-budget.draft.sql.
-- Somente o backend autorizado poderá emitir depois de comprovar identidade.
-- Não procura, cria ou vincula contas por WhatsApp ou data de nascimento.
create table customer_access_private.activation_requests (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null references public.customer_profiles(auth_user_id) on delete cascade,
 activation_digest bytea not null unique check (octet_length(activation_digest)=32),
 device_digest bytea not null check (octet_length(device_digest)=32),
 purpose text not null check (purpose in ('enroll','recover')),
 created_at timestamptz not null default statement_timestamp(),
 expires_at timestamptz not null,
 consumed_at timestamptz,
 revoked_at timestamptz,
 check (expires_at>created_at and expires_at<=created_at+interval '10 minutes'),
 check (consumed_at is null or consumed_at>=created_at),
 check (revoked_at is null or revoked_at>=created_at)
);
alter table customer_access_private.activation_requests enable row level security;
revoke all on table customer_access_private.activation_requests from public,anon,authenticated,service_role;
create index customer_activation_expiration_idx on customer_access_private.activation_requests(expires_at);
create index customer_activation_account_idx on customer_access_private.activation_requests(auth_user_id);

-- Consumo de uso único, com confirmação da identidade previamente resolvida
-- e do dispositivo. O chamador confiável deve usar na mesma transação da
-- inscrição definitiva do dispositivo. Não gera sessão Auth ou privilégios.
create function customer_access_private.consume_activation(
 p_user uuid,p_activation bytea,p_device bytea,p_purpose text
) returns boolean language plpgsql security invoker set search_path=''
as $$
declare v_id uuid;
begin
 if p_user is null or p_activation is null or p_device is null or p_purpose is null
 or octet_length(p_activation)<>32 or octet_length(p_device)<>32
 or p_purpose not in ('enroll','recover') then return false; end if;
 update customer_access_private.activation_requests
 set consumed_at=clock_timestamp()
 where auth_user_id=p_user and activation_digest=p_activation and device_digest=p_device
 and purpose=p_purpose and consumed_at is null and revoked_at is null
 and expires_at>clock_timestamp()
 returning id into v_id;
 return v_id is not null;
end;
$$;
revoke all on function customer_access_private.consume_activation(uuid,bytea,bytea,text) from public,anon,authenticated,service_role;
comment on table customer_access_private.activation_requests is 'Ativação privada de dispositivo para identidade previamente comprovada; armazena somente digests.';


-- Origem: customer-pin-device-enrollment
-- Rascunho QA: credencial privada de dispositivo, após ativação comprovada.
-- O backend confiável produz digest do segredo aleatório do dispositivo e
-- verificador do PIN com KDF e pepper fora do banco. Nunca enviar PIN bruto.
create table customer_access_private.devices (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null references public.customer_profiles(auth_user_id) on delete cascade,
 device_digest bytea not null unique check(octet_length(device_digest)=32),
 pin_verifier bytea not null check(octet_length(pin_verifier)=32),
 pin_salt bytea not null check(octet_length(pin_salt)=16),
 verifier_version smallint not null default 1 check(verifier_version=1),
 created_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz
);
alter table customer_access_private.devices enable row level security;
revoke all on table customer_access_private.devices from public,anon,authenticated,service_role;
create index customer_devices_owner_idx on customer_access_private.devices(auth_user_id);

-- Consome a ativação e grava o aparelho na mesma transação.
-- Sem busca por telefone, mudança de perfil, criação de usuário Auth ou emissão de sessão.
-- O endpoint futuro precisa comprovar identidade e aplicar orçamento de tentativas.
create function customer_access_private.enroll_device(
 p_user uuid,p_activation bytea,p_device bytea,p_verifier bytea,p_salt bytea
) returns uuid language plpgsql security invoker set search_path=''
as $$
declare v_id uuid;
begin
 if p_verifier is null or octet_length(p_verifier)<>32 or p_salt is null or octet_length(p_salt)<>16 then return null; end if;
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found then return null; end if;
 if not customer_access_private.consume_activation(p_user,p_activation,p_device,'enroll') then return null; end if;
 insert into customer_access_private.devices(auth_user_id,device_digest,pin_verifier,pin_salt)
 values(p_user,p_device,p_verifier,p_salt) returning id into v_id;
 return v_id;
exception when unique_violation then
 -- O bloco PL/pgSQL reverte também o consumo da ativação antes de retornar.
 return null;
end;
$$;
revoke all on function customer_access_private.enroll_device(uuid,bytea,bytea,bytea,bytea) from public,anon,authenticated,service_role;


-- Origem: customer-pin-service-gateway
-- CONTRATO EXPERIMENTAL QA. Dependências: quatro rascunhos customer-pin anteriores.
-- O serviço confiável deve autenticar a identidade, aplicar limites e proteger a credencial.
-- Não concede acesso de anon/authenticated nem altera registros Auth existentes.
create table customer_access_private.service_secret (
 singleton boolean primary key default true check(singleton),
 pepper bytea not null check(octet_length(pepper)=32)
);
alter table customer_access_private.service_secret enable row level security;
insert into customer_access_private.service_secret(pepper) values(extensions.gen_random_bytes(32));
revoke all on customer_access_private.service_secret from public,anon,authenticated,service_role;

create table customer_access_private.recovery_keys (
 auth_user_id uuid primary key references public.customer_profiles(auth_user_id) on delete cascade,
 key_digest bytea not null unique check(octet_length(key_digest)=32),
 previous_digest bytea check(previous_digest is null or octet_length(previous_digest)=32),
 current_device_digest bytea not null check(octet_length(current_device_digest)=32),
 updated_at timestamptz not null default clock_timestamp()
);
alter table customer_access_private.recovery_keys enable row level security;
revoke all on customer_access_private.recovery_keys from public,anon,authenticated,service_role;

-- Somente o serviço Edge autorizado pode executar os wrappers SECURITY INVOKER.
grant usage on schema customer_access_private to service_role;
grant select on customer_access_private.service_secret to service_role;
grant select,insert,update on customer_access_private.attempt_windows,customer_access_private.devices,customer_access_private.recovery_keys to service_role;
grant execute on function customer_access_private.reserve_attempt(bytea,bytea,bytea) to service_role;

create function public.customer_pin_service_secret() returns text
 language sql stable security invoker set search_path=''
as $$select encode(pepper,'hex') from customer_access_private.service_secret where singleton$$;

create function public.customer_pin_service_attempt(p_account text,p_device text,p_origin text) returns boolean
 language plpgsql security invoker set search_path=''
as $$begin
 if p_account is null or p_device is null or p_origin is null
 or p_account !~ '^[0-9a-f]{64}$' or p_device !~ '^[0-9a-f]{64}$' or p_origin !~ '^[0-9a-f]{64}$' then return false; end if;
 return customer_access_private.reserve_attempt(decode(p_account,'hex'),decode(p_device,'hex'),decode(p_origin,'hex'));
end$$;

create function public.customer_pin_service_device(p_device text) returns jsonb
 language sql stable security invoker set search_path=''
as $$select jsonb_build_object('userId',auth_user_id,'verifier',encode(pin_verifier,'hex'),'salt',encode(pin_salt,'hex'),'revoked',revoked_at is not null)
 from customer_access_private.devices where device_digest=decode(p_device,'hex')$$;

-- Inscrição de uma identidade NOVA, criada pelo Admin API como cliente.
-- O serviço deve verificar app_metadata e ausência de papéis operacionais antes de chamar.
create function public.customer_pin_service_enroll(p_user uuid,p_device text,p_verifier text,p_salt text,p_recovery text) returns boolean
 language plpgsql security invoker set search_path=''
as $$begin
 if p_user is null or p_device is null or p_verifier is null or p_salt is null or p_recovery is null
 or p_device !~ '^[0-9a-f]{64}$' or p_verifier !~ '^[0-9a-f]{64}$' or p_salt !~ '^[0-9a-f]{32}$' or p_recovery !~ '^[0-9a-f]{64}$' then return false; end if;
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found then return false; end if;
 if exists(select 1 from customer_access_private.devices where auth_user_id=p_user) then return false; end if;
 insert into customer_access_private.devices(auth_user_id,device_digest,pin_verifier,pin_salt)
 values(p_user,decode(p_device,'hex'),decode(p_verifier,'hex'),decode(p_salt,'hex'));
 insert into customer_access_private.recovery_keys(auth_user_id,key_digest,current_device_digest)
 values(p_user,decode(p_recovery,'hex'),decode(p_device,'hex'));
 return true;
 exception when unique_violation then return false;
end$$;

create function public.customer_pin_service_recovery_owner(p_recovery text) returns uuid
 language sql stable security invoker set search_path=''
as $$select auth_user_id from customer_access_private.recovery_keys where key_digest=decode(p_recovery,'hex')$$;

-- A prova de recuperação é um segredo aleatório, não WhatsApp/nascimento.
-- Revoga todos os aparelhos e gira o código atomicamente. A sessão Auth é revogada separadamente.
create function public.customer_pin_service_recover(p_user uuid,p_old text,p_device text,p_verifier text,p_salt text,p_new text) returns boolean
 language plpgsql security invoker set search_path=''
as $$begin
 if p_user is null or p_old is null or p_device is null or p_verifier is null or p_salt is null or p_new is null
 or p_old !~ '^[0-9a-f]{64}$' or p_device !~ '^[0-9a-f]{64}$' or p_verifier !~ '^[0-9a-f]{64}$' or p_salt !~ '^[0-9a-f]{32}$' or p_new !~ '^[0-9a-f]{64}$' or p_old=p_new then return false; end if;
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found then return false; end if;
 perform 1 from customer_access_private.recovery_keys where auth_user_id=p_user and key_digest=decode(p_old,'hex') for update;
 if not found then return false; end if;
 update customer_access_private.devices set revoked_at=clock_timestamp() where auth_user_id=p_user and revoked_at is null;
 insert into customer_access_private.devices(auth_user_id,device_digest,pin_verifier,pin_salt)
 values(p_user,decode(p_device,'hex'),decode(p_verifier,'hex'),decode(p_salt,'hex'));
 update customer_access_private.recovery_keys set previous_digest=key_digest,key_digest=decode(p_new,'hex'),
 current_device_digest=decode(p_device,'hex'),updated_at=clock_timestamp() where auth_user_id=p_user;
 return true;
 exception when unique_violation then return false;
end$$;

revoke all on function public.customer_pin_service_secret(),public.customer_pin_service_attempt(text,text,text),
public.customer_pin_service_device(text),public.customer_pin_service_enroll(uuid,text,text,text,text),
public.customer_pin_service_recovery_owner(text),public.customer_pin_service_recover(uuid,text,text,text,text,text)
from public,anon,authenticated,service_role;
grant execute on function public.customer_pin_service_secret(),public.customer_pin_service_attempt(text,text,text),
public.customer_pin_service_device(text),public.customer_pin_service_enroll(uuid,text,text,text,text),
public.customer_pin_service_recovery_owner(text),public.customer_pin_service_recover(uuid,text,text,text,text,text)
to service_role;
