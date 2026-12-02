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
