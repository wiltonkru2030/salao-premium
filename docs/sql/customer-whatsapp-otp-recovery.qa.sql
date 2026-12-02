-- Finalização transacional da recuperação após OTP válido, somente pelo serviço.
create or replace function public.customer_wa_otp_apply_recovery(p_id uuid,p_phone text,p_device text,p_verifier text,p_salt text,p_new text)
returns uuid language plpgsql set search_path='' as $$
declare row customer_access_private.whatsapp_otp%rowtype; prior text;
begin
 select * into row from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or row.purpose<>'recover' or row.auth_user_id is null or row.verified_at is null or row.consumed_at is null or row.expires_at<=now() or row.phone is distinct from p_phone or row.device_digest is distinct from p_device then return null; end if;
 perform 1 from public.customer_profiles where auth_user_id=row.auth_user_id and phone_e164=p_phone for update;
 if not found or (select count(*) from public.customer_profiles where phone_e164=p_phone)<>1 then return null; end if;
 if not exists(select 1 from customer_access_private.whatsapp_verified v join auth.users u on u.id=v.auth_user_id where v.auth_user_id=row.auth_user_id and v.phone=p_phone and u.raw_app_meta_data->>'account_type'='customer' and u.raw_app_meta_data->>'customer_pin_only'='true') then return null; end if;
 if exists(select 1 from public.org_memberships where user_id=row.auth_user_id) or exists(select 1 from public.branch_memberships where user_id=row.auth_user_id) or exists(select 1 from public.professionals where profile_id=row.auth_user_id) then return null; end if;
 select encode(key_digest,'hex') into prior from customer_access_private.recovery_keys where auth_user_id=row.auth_user_id for update;
 if prior is null or not public.customer_pin_service_recover(row.auth_user_id,prior,p_device,p_verifier,p_salt,p_new) then return null; end if;
 update customer_access_private.whatsapp_otp set verified_at=null where id=p_id;
 return row.auth_user_id;
end $$;
revoke all on function public.customer_wa_otp_apply_recovery(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.customer_wa_otp_apply_recovery(uuid,text,text,text,text,text) to service_role;
-- Alteração do contato invalida a confirmação anterior, inclusive retorno ao número antigo.
create or replace function customer_access_private.invalidate_wa_verification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.phone_e164 is distinct from old.phone_e164 then
  delete from customer_access_private.whatsapp_verified where auth_user_id=new.auth_user_id;
  update customer_access_private.whatsapp_otp set consumed_at=coalesce(consumed_at,now()),verified_at=null where auth_user_id=new.auth_user_id;
 end if;
 return new;
end $$;
revoke all on function customer_access_private.invalidate_wa_verification() from public,anon,authenticated;
drop trigger if exists invalidate_wa_verification on public.customer_profiles;
create trigger invalidate_wa_verification after update of phone_e164 on public.customer_profiles for each row execute function customer_access_private.invalidate_wa_verification();
