-- QA: consulta mínima de elegibilidade; não concede leitura de auth.users ao serviço.
create or replace function customer_access_private.wa_customer_eligible(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from auth.users u where u.id=p_user
 and u.raw_app_meta_data->>'account_type'='customer'
 and u.raw_app_meta_data->>'customer_pin_only'='true'
 and u.email ~ '^sp-[a-f0-9]{40}@customer[.]invalid$'
 and not exists(select 1 from public.org_memberships m where m.user_id=u.id)
 and not exists(select 1 from public.branch_memberships m where m.user_id=u.id)
 and not exists(select 1 from public.professionals m where m.profile_id=u.id));
$$;
revoke all on function customer_access_private.wa_customer_eligible(uuid) from public,anon,authenticated;
grant execute on function customer_access_private.wa_customer_eligible(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.customer_wa_otp_apply_recovery(p_id uuid, p_phone text, p_device text, p_verifier text, p_salt text, p_new text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare row customer_access_private.whatsapp_otp%rowtype; prior text;
begin
 select * into row from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or row.purpose<>'recover' or row.auth_user_id is null or row.verified_at is null or row.consumed_at is null or row.expires_at<=now() or row.phone is distinct from p_phone or row.device_digest is distinct from p_device then return null; end if;
 perform 1 from public.customer_profiles where auth_user_id=row.auth_user_id and phone_e164=p_phone for update;
 if not found or (select count(*) from public.customer_profiles where phone_e164=p_phone)<>1 then return null; end if;
 if not exists(select 1 from customer_access_private.whatsapp_verified v where v.auth_user_id=row.auth_user_id and v.phone=p_phone and customer_access_private.wa_customer_eligible(v.auth_user_id)) then return null; end if;
 if exists(select 1 from public.org_memberships where user_id=row.auth_user_id) or exists(select 1 from public.branch_memberships where user_id=row.auth_user_id) or exists(select 1 from public.professionals where profile_id=row.auth_user_id) then return null; end if;
 select encode(key_digest,'hex') into prior from customer_access_private.recovery_keys where auth_user_id=row.auth_user_id for update;
 if prior is null or not public.customer_pin_service_recover(row.auth_user_id,prior,p_device,p_verifier,p_salt,p_new) then return null; end if;
 update customer_access_private.whatsapp_otp set verified_at=null where id=p_id;
 return row.auth_user_id;
end $function$;

CREATE OR REPLACE FUNCTION public.customer_wa_otp_bind(p_id uuid, p_user uuid, p_device text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare row customer_access_private.whatsapp_otp%rowtype;
begin
 select * into row from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or row.purpose<>'enroll' or row.auth_user_id is not null or row.verified_at is null or row.expires_at<=now() or row.device_digest is distinct from p_device then return false; end if;
 if not exists(select 1 from public.customer_profiles p where p.auth_user_id=p_user and p.phone_e164=row.phone and customer_access_private.wa_customer_eligible(p.auth_user_id)) then return false; end if;
 insert into customer_access_private.whatsapp_verified(auth_user_id,phone) values(p_user,row.phone);
 update customer_access_private.whatsapp_otp set auth_user_id=p_user where id=p_id;
 return true;
exception when unique_violation then return false;
end $function$;

CREATE OR REPLACE FUNCTION public.customer_wa_otp_reserve(p_id uuid, p_phone text, p_purpose text, p_device text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; who uuid; eligible boolean:=false;
begin
 if p_id is null or p_phone is null or p_phone !~ '^\+55[1-9][0-9]9[0-9]{8}$' or p_purpose is null or p_purpose not in ('enroll','recover') or p_device is null or p_device !~ '^[0-9a-f]{64}$' or p_code is null or p_code !~ '^[0-9a-f]{64}$' then return jsonb_build_object('allowed',false); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sp-wa-otp-global',0));
 delete from customer_access_private.whatsapp_otp where created_at<now()-interval '1 day';
 if (select count(*) from customer_access_private.whatsapp_otp where created_at>now()-interval '1 hour')>=30
 or (select count(*) from customer_access_private.whatsapp_otp where phone=p_phone and created_at>now()-interval '1 hour')>=3
 or exists(select 1 from customer_access_private.whatsapp_otp where phone=p_phone and created_at>now()-interval '60 seconds')
 then return jsonb_build_object('allowed',false); end if;
 select count(*) into n from public.customer_profiles where phone_e164=p_phone;
 if p_purpose='enroll' then eligible:=n=0;
 elsif n=1 then
  select v.auth_user_id into who from customer_access_private.whatsapp_verified v join public.customer_profiles p on p.auth_user_id=v.auth_user_id
   where v.phone=p_phone and p.phone_e164=p_phone
   and customer_access_private.wa_customer_eligible(v.auth_user_id);
  eligible:=who is not null;
 end if;
 update customer_access_private.whatsapp_otp set consumed_at=now() where phone=p_phone and consumed_at is null;
 insert into customer_access_private.whatsapp_otp(id,phone,purpose,device_digest,code_digest,auth_user_id)
 values(p_id,p_phone,p_purpose,p_device,p_code,who);
 return jsonb_build_object('allowed',true,'send',eligible);
end $function$;
revoke all on function public.customer_wa_otp_reserve(uuid,text,text,text,text),public.customer_wa_otp_bind(uuid,uuid,text),public.customer_wa_otp_apply_recovery(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.customer_wa_otp_reserve(uuid,text,text,text,text),public.customer_wa_otp_bind(uuid,uuid,text),public.customer_wa_otp_apply_recovery(uuid,text,text,text,text,text) to service_role;