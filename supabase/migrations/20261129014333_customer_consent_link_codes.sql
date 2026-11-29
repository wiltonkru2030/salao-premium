-- Código temporário, exclusivo da identidade autenticada, para solicitar vínculo legado.
create table private.customer_link_codes (
 auth_user_id uuid primary key references auth.users(id) on delete cascade,
 code uuid not null unique default gen_random_uuid(),
 expires_at timestamptz not null default now()+interval '10 minutes'
);
alter table private.customer_link_codes enable row level security;
revoke all on private.customer_link_codes from public,anon,authenticated;
create function private.issue_customer_link_code() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result private.customer_link_codes%rowtype;
begin
 if actor is null or not exists(select 1 from public.customer_profiles p where p.auth_user_id=actor and p.phone_e164 is not null and p.birth_date is not null and lower(trim(p.full_name))<>'cliente') then
 raise exception 'Complete seu cadastro antes de gerar o código.' using errcode='42501';end if;
 insert into private.customer_link_codes(auth_user_id) values(actor)
 on conflict(auth_user_id) do update set code=gen_random_uuid(),expires_at=now()+interval '10 minutes'
 returning * into result;
 return jsonb_build_object('code',result.code,'expires_at',result.expires_at);
end $$;
create function public.issue_customer_link_code() returns jsonb
language sql security invoker set search_path='' as $$select private.issue_customer_link_code()$$;
create function private.request_customer_link_by_code(p_org_id uuid,p_customer_id uuid,p_code uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target_user uuid; request_id uuid;
begin
 if actor is null or not private.has_org_role(p_org_id,array['owner','admin']::text[]) then raise exception 'Sem permissão para solicitar vínculo.' using errcode='42501';end if;
 if not exists(select 1 from public.customers c where c.org_id=p_org_id and c.id=p_customer_id and c.active) then raise exception 'Cadastro indisponível.' using errcode='42501';end if;
 select l.auth_user_id into target_user from private.customer_link_codes l where l.code=p_code and l.expires_at>now() for update;
 if target_user is null then raise exception 'Código inválido ou expirado.' using errcode='22023';end if;
 request_id:=private.request_customer_legacy_link(p_org_id,p_customer_id,target_user);
 delete from private.customer_link_codes where auth_user_id=target_user and code=p_code;
 return request_id;
end $$;
create function public.request_customer_link_by_code(p_org_id uuid,p_customer_id uuid,p_code uuid) returns uuid
language sql security invoker set search_path='' as $$select private.request_customer_link_by_code($1,$2,$3)$$;
revoke all on function private.issue_customer_link_code(),public.issue_customer_link_code(),private.request_customer_link_by_code(uuid,uuid,uuid),public.request_customer_link_by_code(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.issue_customer_link_code(),public.issue_customer_link_code(),private.request_customer_link_by_code(uuid,uuid,uuid),public.request_customer_link_by_code(uuid,uuid,uuid) to authenticated;
comment on table private.customer_link_codes is 'Código aleatório descartável de 10 minutos. Gerar novo invalida o anterior. Solicitar não concede acesso; confirmação autenticada continua obrigatória.';
