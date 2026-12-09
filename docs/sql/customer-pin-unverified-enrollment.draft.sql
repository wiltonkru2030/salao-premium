-- QA CANDIDATE: no deploy live. Requires reviewed recovery V2.
-- A provisional contact is not an exclusive identifier. Only backend-created
-- PIN identities with trusted app_metadata may use provisional semantics.
create or replace function customer_access_private.guard_pin_phone()
returns trigger language plpgsql security definer set search_path='' as $$
declare provisional boolean;
begin
 if tg_op='UPDATE' and new.phone_e164 is not distinct from old.phone_e164 then return new; end if;
 select coalesce(u.raw_app_meta_data->>'customer_pin_only'='true'
  and u.raw_app_meta_data->>'customer_pin_provisional'='true',false)
 into provisional from auth.users u where u.id=new.auth_user_id;
 -- PIN verifier is bound to the original number; changing it requires a
 -- separate authenticated rebind protocol. Do not permit profile edits to break it.
 if tg_op='UPDATE' and provisional then
  raise exception using errcode='22023',message='Altere o WhatsApp pelo fluxo seguro de acesso.';
 end if;
 if new.phone_e164 is null or new.phone_e164='' then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('customer-pin-phone:'||new.phone_e164,0));
 -- Do not let provisional rows block a normal signup or another provisional
 -- identity. Neither may claim the history or verification of another account.
 if coalesce(provisional,false) then
  return new;
 end if;
 if exists (
  select 1 from public.customer_profiles p join auth.users u on u.id=p.auth_user_id
  where p.phone_e164=new.phone_e164 and p.auth_user_id<>new.auth_user_id
  and (u.raw_app_meta_data->>'customer_pin_only'='true' or exists (
   select 1 from auth.users n where n.id=new.auth_user_id and n.raw_app_meta_data->>'customer_pin_only'='true'
  ))
  and (u.raw_app_meta_data->>'customer_pin_provisional' is distinct from 'true'
    or exists(select 1 from customer_access_private.whatsapp_verified v
      where v.auth_user_id=p.auth_user_id and v.phone=p.phone_e164))
 ) then raise exception using errcode='23505',message='Não foi possível cadastrar este contato. Utilize a recuperação de acesso.'; end if;
 return new;
end $$;
revoke all on function customer_access_private.guard_pin_phone() from public,anon,authenticated,service_role;

-- Only the service may check that the reviewed recovery contracts and trigger
-- are installed. This is a schema readiness check, not a guarantee of delivery.
create or replace function public.customer_pin_service_provisional_ready()
returns boolean language sql stable security invoker set search_path='' as $$
 select to_regprocedure('public.customer_wa_otp_reserve_recovery_v2(uuid,text,text,text,text)') is not null
 and to_regprocedure('public.customer_wa_otp_complete_recovery_v2(uuid,text,text,text,text,text,text,text)') is not null
 and exists(select 1 from pg_catalog.pg_trigger t
  where t.tgrelid='public.customer_profiles'::regclass
  and t.tgname='guard_pin_phone' and t.tgenabled in ('O','A')
  and t.tgfoid='customer_access_private.guard_pin_phone()'::regprocedure);
$$;
revoke all on function public.customer_pin_service_provisional_ready() from public,anon,authenticated,service_role;
grant execute on function public.customer_pin_service_provisional_ready() to service_role;
