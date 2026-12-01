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
