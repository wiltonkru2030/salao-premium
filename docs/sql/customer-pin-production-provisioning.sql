-- Produção: reserva confiável antes da criação do Auth. Sem confiar em user_metadata.
create table customer_access_private.provisioning_intents (
 email_alias text primary key check(email_alias ~ '^sp-[a-f0-9]{40}@customer[.]invalid$'),
 expires_at timestamptz not null,
 consumed_at timestamptz
);
alter table customer_access_private.provisioning_intents enable row level security;
revoke all on customer_access_private.provisioning_intents from public,anon,authenticated,service_role;
grant select,insert,update on customer_access_private.provisioning_intents to service_role;
create function public.customer_pin_service_reserve_provisioning(p_email text) returns boolean
language plpgsql security invoker set search_path=''
as $$begin
 if p_email is null or p_email !~ '^sp-[a-f0-9]{40}@customer[.]invalid$' then return false; end if;
 insert into customer_access_private.provisioning_intents(email_alias,expires_at)
 values(p_email,clock_timestamp()+interval '2 minutes')
 on conflict(email_alias) do update set expires_at=excluded.expires_at
 where customer_access_private.provisioning_intents.consumed_at is null;
 return found;
end$$;
revoke all on function public.customer_pin_service_reserve_provisioning(text) from public,anon,authenticated,service_role;
grant execute on function public.customer_pin_service_reserve_provisioning(text) to service_role;
CREATE OR REPLACE FUNCTION private.bootstrap_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 new_org uuid;
 org_name text;
 full_name text;
 account_type text;
begin
 full_name:=coalesce(
   nullif(trim(new.raw_user_meta_data->>'full_name'),''),
   split_part(coalesce(new.email,''),'@',1)
 );
 account_type:=coalesce(new.raw_user_meta_data->>'account_type','');

 -- A reserva do alias é criada apenas pelo serviço confiável antes do Admin API.
 -- O Auth pode gravar app_metadata depois do INSERT que dispara este gatilho.
 update customer_access_private.provisioning_intents set consumed_at=clock_timestamp()
 where email_alias=new.email and consumed_at is null and expires_at>clock_timestamp();
 if found then
   insert into public.profiles(id,full_name) values(new.id,coalesce(nullif(full_name,''),'Cliente')) on conflict(id) do nothing;
   return new;
 end if;
 -- Internal/professional accounts are linked to an existing salon by the
 -- administrator's provisioning flow. They must never receive a new owner tenant.
 if account_type in ('professional','receptionist','staff') then
   insert into public.profiles(id,full_name)
   values(new.id,full_name)
   on conflict(id) do update set full_name=excluded.full_name;
   return new;
 end if;

 org_name:=coalesce(
   nullif(trim(new.raw_user_meta_data->>'organization_name'),''),
   'Meu Salão'
 );
 insert into public.organizations(name) values(org_name) returning id into new_org;
 insert into public.profiles(id,full_name) values(new.id,full_name)
   on conflict(id) do update set full_name=excluded.full_name;
 insert into public.org_memberships(org_id,user_id,role,status)
 values(new_org,new.id,'owner','active');
 insert into public.branches(org_id,name,is_main)
 values(new_org,'Unidade Matriz',true);
 return new;
end;
$function$;
-- Serializa novos contatos PIN sem mesclar identidades ou alterar registros históricos.
create function customer_access_private.guard_pin_phone() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.phone_e164 is null or new.phone_e164='' then return new; end if;
 if tg_op='UPDATE' and new.phone_e164 is not distinct from old.phone_e164 then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-pin-phone:'||new.phone_e164,0));
 if exists (
  select 1 from public.customer_profiles p join auth.users u on u.id=p.auth_user_id
  where p.phone_e164=new.phone_e164 and p.auth_user_id<>new.auth_user_id
  and (u.raw_app_meta_data->>'customer_pin_only'='true' or exists (
   select 1 from auth.users n where n.id=new.auth_user_id and n.raw_app_meta_data->>'customer_pin_only'='true'
  ))
 ) then raise exception using errcode='23505',message='Não foi possível cadastrar este contato. Utilize a recuperação de acesso.'; end if;
 return new;
end $$;
revoke all on function customer_access_private.guard_pin_phone() from public,anon,authenticated,service_role;
create trigger guard_pin_phone before insert or update of phone_e164 on public.customer_profiles for each row execute function customer_access_private.guard_pin_phone();
