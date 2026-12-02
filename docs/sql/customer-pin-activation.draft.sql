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
