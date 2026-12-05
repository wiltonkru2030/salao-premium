-- Base privada de recuperação por e-mail (QA primeiro).
-- Não substitui auth.users.email, não cria sessão e não vincula contatos automaticamente.
-- Nenhuma interface pública ou permissão de serviço é concedida nesta etapa.
create table customer_access_private.recovery_emails (
 auth_user_id uuid primary key references public.customer_profiles(auth_user_id) on delete cascade,
 email_normalized text not null unique
  check (email_normalized=lower(btrim(email_normalized)) and char_length(email_normalized) between 3 and 254
    and email_normalized ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    and email_normalized not like '%@customer.invalid'),
 verified_at timestamptz not null,
 revision uuid not null default gen_random_uuid()
);
alter table customer_access_private.recovery_emails enable row level security;
revoke all on customer_access_private.recovery_emails from public,anon,authenticated,service_role;

create table customer_access_private.recovery_email_challenges (
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null references public.customer_profiles(auth_user_id) on delete cascade,
 purpose text not null check(purpose in ('verify_email','recover_pin')),
 email_normalized text not null
  check (email_normalized=lower(btrim(email_normalized)) and char_length(email_normalized) between 3 and 254
    and email_normalized ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    and email_normalized not like '%@customer.invalid'),
 token_digest bytea not null unique check(octet_length(token_digest)=32),
 device_digest bytea not null check(octet_length(device_digest)=32),
 method_revision uuid,
 issued_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 consumed_at timestamptz,
 revoked_at timestamptz,
 check(expires_at>issued_at and expires_at<=issued_at+interval '10 minutes'),
 check(consumed_at is null or (consumed_at>=issued_at and consumed_at<=expires_at)),
 check(revoked_at is null or revoked_at>=issued_at),
 check((purpose='verify_email' and method_revision is null) or (purpose='recover_pin' and method_revision is not null))
);
alter table customer_access_private.recovery_email_challenges enable row level security;
revoke all on customer_access_private.recovery_email_challenges from public,anon,authenticated,service_role;
create index customer_email_challenges_owner_idx on customer_access_private.recovery_email_challenges(auth_user_id,purpose,issued_at desc);
create index customer_email_challenges_expiry_idx on customer_access_private.recovery_email_challenges(expires_at);
comment on table customer_access_private.recovery_emails is 'Endereço comprovado por desafio de recuperação; não equivale ao e-mail editável do perfil.';
comment on table customer_access_private.recovery_email_challenges is 'Desafio vinculado à identidade, finalidade e aparelho. Armazena apenas digest; consumo futuro deve ser atômico com a operação autorizada.';
