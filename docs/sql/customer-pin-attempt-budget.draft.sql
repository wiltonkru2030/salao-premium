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
