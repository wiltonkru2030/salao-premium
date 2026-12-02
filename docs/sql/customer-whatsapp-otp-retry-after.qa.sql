CREATE OR REPLACE FUNCTION public.customer_wa_otp_reserve(p_id uuid, p_phone text, p_purpose text, p_device text, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer; who uuid; eligible boolean:=false; ts timestamptz; phone_count integer; global_count integer; phone_first timestamptz; global_first timestamptz; last_phone timestamptz; retry_at timestamptz;
begin
 if p_id is null or p_phone is null or p_phone !~ '^\+55[1-9][0-9]9[0-9]{8}$' or p_purpose is null or p_purpose not in ('enroll','recover') or p_device is null or p_device !~ '^[0-9a-f]{64}$' or p_code is null or p_code !~ '^[0-9a-f]{64}$' then return jsonb_build_object('allowed',false); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sp-wa-otp-global',0));
 ts:=clock_timestamp();
 delete from customer_access_private.whatsapp_otp where created_at<ts-interval '1 day';
 -- Mesma janela para cadastro e recuperação; prazo real calculado sob o lock.
 select count(*),min(created_at) into global_count,global_first from customer_access_private.whatsapp_otp where created_at>ts-interval '1 hour';
 select count(*),min(created_at),max(created_at) into phone_count,phone_first,last_phone from customer_access_private.whatsapp_otp where phone=p_phone and created_at>ts-interval '1 hour';
 retry_at:=greatest(ts,coalesce(last_phone+interval '60 seconds',ts),case when phone_count>=3 then phone_first+interval '1 hour' else ts end,case when global_count>=30 then global_first+interval '1 hour' else ts end);
 if retry_at>ts then return jsonb_build_object('allowed',false,'retryAfter',greatest(1,ceil(extract(epoch from retry_at-ts))::integer)); end if;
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
 retry_at:=greatest(ts+interval '60 seconds',case when phone_count+1>=3 then coalesce(phone_first,ts)+interval '1 hour' else ts end,case when global_count+1>=30 then coalesce(global_first,ts)+interval '1 hour' else ts end);
 return jsonb_build_object('allowed',true,'send',eligible,'retryAfter',greatest(60,ceil(extract(epoch from retry_at-ts))::integer));
end $function$;
revoke all on function public.customer_wa_otp_reserve(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.customer_wa_otp_reserve(uuid,text,text,text,text) to service_role;