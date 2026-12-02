-- QA: protege novas inscrições PIN contra duplicação de contato, sem alterar registros existentes.
-- O telefone NÃO é prova de identidade; esta restrição não autoriza vinculação de contas.
create or replace function customer_access_private.guard_pin_phone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.phone_e164 is null or new.phone_e164='' then return new; end if;
 if tg_op='UPDATE' and new.phone_e164 is not distinct from old.phone_e164 then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-pin-phone:'||new.phone_e164,0));
 if exists (
  select 1 from public.customer_profiles p
  join auth.users u on u.id=p.auth_user_id
  where p.phone_e164=new.phone_e164 and p.auth_user_id<>new.auth_user_id
  and (u.raw_app_meta_data->>'customer_pin_only'='true' or exists (
   select 1 from auth.users n where n.id=new.auth_user_id and n.raw_app_meta_data->>'customer_pin_only'='true'
  ))
 ) then raise exception using errcode='23505',message='Não foi possível cadastrar este contato. Utilize a recuperação de acesso.'; end if;
 return new;
end;
$$;
revoke all on function customer_access_private.guard_pin_phone() from public,anon,authenticated;
drop trigger if exists guard_pin_phone_qa on public.customer_profiles;
create trigger guard_pin_phone_qa before insert or update of phone_e164 on public.customer_profiles for each row execute function customer_access_private.guard_pin_phone();
