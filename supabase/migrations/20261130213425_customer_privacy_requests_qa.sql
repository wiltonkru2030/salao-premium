-- Solicitações de privacidade da identidade global. Não exclui dados nem contas automaticamente.
create table private.customer_privacy_requests(
 id uuid primary key default gen_random_uuid(),
 auth_user_id uuid not null references auth.users(id) on delete restrict,
 kind text not null check(kind in ('access','correction','deletion')),
 status text not null default 'pending' check(status in ('pending','in_review','completed','declined')),
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 check((status in ('completed','declined'))=(resolved_at is not null))
);
alter table private.customer_privacy_requests enable row level security;
revoke all on private.customer_privacy_requests from public,anon,authenticated;
create unique index customer_privacy_one_open_kind on private.customer_privacy_requests(auth_user_id,kind) where status in ('pending','in_review');
create function private.request_customer_privacy(p_kind text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r private.customer_privacy_requests%rowtype;
begin
 if u is null then raise exception 'Entre na sua conta.' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('access','correction','deletion') then raise exception 'Solicitação inválida.' using errcode='22023';end if;
 if not exists(select 1 from public.customer_profiles p where p.auth_user_id=u) then raise exception 'Perfil indisponível.' using errcode='42501';end if;
 insert into private.customer_privacy_requests(auth_user_id,kind) values(u,p_kind)
 on conflict(auth_user_id,kind) where status in ('pending','in_review') do nothing returning * into r;
 if not found then select * into r from private.customer_privacy_requests x where x.auth_user_id=u and x.kind=p_kind and x.status in ('pending','in_review');end if;
 if r.id is null then raise exception 'Atualize a consulta.' using errcode='40001';end if;
 return jsonb_build_object('id',r.id,'kind',r.kind,'status',r.status,'created_at',r.created_at,'resolved_at',r.resolved_at);
end $$;
create function public.request_customer_privacy(p_kind text) returns jsonb language sql security invoker set search_path='' as $$select private.request_customer_privacy($1)$$;
create function private.list_my_customer_privacy_requests() returns table(id uuid,kind text,status text,created_at timestamptz,resolved_at timestamptz) language sql stable security definer set search_path='' as $$
 select r.id,r.kind,r.status,r.created_at,r.resolved_at from private.customer_privacy_requests r where r.auth_user_id=auth.uid() and auth.uid() is not null order by r.created_at desc,r.id desc limit 100
$$;
create function public.list_my_customer_privacy_requests() returns table(id uuid,kind text,status text,created_at timestamptz,resolved_at timestamptz) language sql stable security invoker set search_path='' as $$select * from private.list_my_customer_privacy_requests()$$;
revoke all on function private.request_customer_privacy(text),public.request_customer_privacy(text),private.list_my_customer_privacy_requests(),public.list_my_customer_privacy_requests() from public,anon,authenticated;
grant execute on function private.request_customer_privacy(text),public.request_customer_privacy(text),private.list_my_customer_privacy_requests(),public.list_my_customer_privacy_requests() to authenticated;
comment on table private.customer_privacy_requests is 'Fila de homologação; acesso exclusivo do operador autorizado. Atendimento e retenção exigem procedimento aprovado antes de produção.';
