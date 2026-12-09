-- CANDIDATO QA / NÃO APLICAR EM PRODUÇÃO.
-- Recuperação v2: OTP + chave para contato não confirmado; OTP para vínculo
-- previamente confirmado. Preserva v1 e não altera guard_pin_phone.

CREATE OR REPLACE FUNCTION public.customer_wa_otp_reserve_recovery_v2(p_id uuid, p_phone text, p_device text, p_code text, p_proof_digest text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare who uuid; eligible boolean:=false; ts timestamptz; phone_count integer; global_count integer; phone_first timestamptz; global_first timestamptz; last_phone timestamptz; retry_at timestamptz;
begin
 if p_id is null or p_phone is null or p_phone !~ '^\+55[1-9][0-9]9[0-9]{8}$' or (p_proof_digest is not null and p_proof_digest !~ '^[0-9a-f]{64}$') or p_device is null or p_device !~ '^[0-9a-f]{64}$' or p_code is null or p_code !~ '^[0-9a-f]{64}$' then return jsonb_build_object('allowed',false); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sp-wa-otp-global',0));
 ts:=clock_timestamp();
 delete from customer_access_private.whatsapp_otp where created_at<ts-interval '1 day';
 -- Mesma janela para cadastro e recuperação; prazo real calculado sob o lock.
 select count(*),min(created_at) into global_count,global_first from customer_access_private.whatsapp_otp where created_at>ts-interval '1 hour';
 select count(*),min(created_at),max(created_at) into phone_count,phone_first,last_phone from customer_access_private.whatsapp_otp where phone=p_phone and created_at>ts-interval '1 hour';
 retry_at:=greatest(ts,coalesce(last_phone+interval '60 seconds',ts),case when phone_count>=3 then phone_first+interval '1 hour' else ts end,case when global_count>=30 then global_first+interval '1 hour' else ts end);
 if retry_at>ts then return jsonb_build_object('allowed',false,'retryAfter',greatest(1,ceil(extract(epoch from retry_at-ts))::integer)); end if;
 -- Seleciona a identidade confirmada ou a identidade exata da chave.
 if p_proof_digest is null then
  select v.auth_user_id into who from customer_access_private.whatsapp_verified v
   join public.customer_profiles p on p.auth_user_id=v.auth_user_id
   where v.phone=p_phone and p.phone_e164=p_phone
   and customer_access_private.wa_customer_eligible(v.auth_user_id);
 else
  select k.auth_user_id into who from customer_access_private.recovery_keys k
   join public.customer_profiles p on p.auth_user_id=k.auth_user_id
   where k.key_digest=decode(p_proof_digest,'hex') and p.phone_e164=p_phone
   and customer_access_private.wa_customer_eligible(k.auth_user_id)
   and not exists(select 1 from customer_access_private.whatsapp_verified v
     where v.phone=p_phone and v.auth_user_id<>k.auth_user_id);
 end if;
 eligible:=who is not null;
 update customer_access_private.whatsapp_otp set consumed_at=now() where phone=p_phone and consumed_at is null;
 insert into customer_access_private.whatsapp_otp(id,phone,purpose,device_digest,code_digest,auth_user_id)
 values(p_id,p_phone,'recover',p_device,p_code,who);
 retry_at:=greatest(ts+interval '60 seconds',case when phone_count+1>=3 then coalesce(phone_first,ts)+interval '1 hour' else ts end,case when global_count+1>=30 then coalesce(global_first,ts)+interval '1 hour' else ts end);
 return jsonb_build_object('allowed',true,'send',eligible,'retryAfter',greatest(60,ceil(extract(epoch from retry_at-ts))::integer));
end $function$;

create or replace function public.customer_wa_otp_complete_recovery_v2(
 p_id uuid,p_phone text,p_device text,p_code text,p_proof_digest text,
 p_verifier text,p_salt text,p_new text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare challenge customer_access_private.whatsapp_otp%rowtype; prior text; already_verified boolean;
begin
 if p_id is null or p_phone is null or p_phone !~ '^\+55[1-9][0-9]9[0-9]{8}$'
 or p_device is null or p_device !~ '^[0-9a-f]{64}$'
 or p_code is null or p_code !~ '^[0-9a-f]{64}$'
 or (p_proof_digest is not null and p_proof_digest !~ '^[0-9a-f]{64}$')
 or p_verifier is null or p_verifier !~ '^[0-9a-f]{64}$'
 or p_salt is null or p_salt !~ '^[0-9a-f]{32}$'
 or p_new is null or p_new !~ '^[0-9a-f]{64}$' then return null; end if;
 select * into challenge from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or challenge.purpose<>'recover' or challenge.consumed_at is not null
 or challenge.verified_at is not null or challenge.expires_at<=clock_timestamp()
 or challenge.attempts>=5 or challenge.phone is distinct from p_phone
 or challenge.device_digest is distinct from p_device then return null; end if;
 update customer_access_private.whatsapp_otp set attempts=attempts+1 where id=p_id;
 if challenge.auth_user_id is null or challenge.code_digest is distinct from p_code then return null; end if;
 perform 1 from public.customer_profiles where auth_user_id=challenge.auth_user_id and phone_e164=p_phone for update;
 if not found or not customer_access_private.wa_customer_eligible(challenge.auth_user_id) then return null; end if;
 select encode(key_digest,'hex') into prior from customer_access_private.recovery_keys
  where auth_user_id=challenge.auth_user_id for update;
 if prior is null or prior=p_new then return null; end if;
 select exists(select 1 from customer_access_private.whatsapp_verified v
  where v.auth_user_id=challenge.auth_user_id and v.phone=p_phone) into already_verified;
 if p_proof_digest is not null and p_proof_digest is distinct from prior then return null; end if;
 if not already_verified and p_proof_digest is distinct from prior then return null; end if;
 if not already_verified then
  if exists(select 1 from customer_access_private.whatsapp_verified v
   where v.phone=p_phone or v.auth_user_id=challenge.auth_user_id) then return null; end if;
  insert into customer_access_private.whatsapp_verified(auth_user_id,phone)
   values(challenge.auth_user_id,p_phone);
 end if;
 if not public.customer_pin_service_recover(challenge.auth_user_id,prior,p_device,p_verifier,p_salt,p_new)
  then raise exception using errcode='P0001',message='Recovery transaction rejected'; end if;
 update customer_access_private.whatsapp_otp set consumed_at=clock_timestamp(),verified_at=null where id=p_id;
 return challenge.auth_user_id;
exception when unique_violation or raise_exception then return null;
end $$;

revoke all on function public.customer_wa_otp_reserve_recovery_v2(uuid,text,text,text,text),
 public.customer_wa_otp_complete_recovery_v2(uuid,text,text,text,text,text,text,text)
 from public,anon,authenticated,service_role;
grant execute on function public.customer_wa_otp_reserve_recovery_v2(uuid,text,text,text,text),
 public.customer_wa_otp_complete_recovery_v2(uuid,text,text,text,text,text,text,text)
 to service_role;
