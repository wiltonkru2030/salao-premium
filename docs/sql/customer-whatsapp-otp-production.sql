-- Candidata à produção: sequência OTP verificada em QA; sem ativar o gateway.
-- Origem: customer-whatsapp-otp.qa.sql / blob 85f5d904b76532df43bdbc747f51d259d6e5d1d8
-- QA: envio limitado, OTP de uso único e vínculo de telefone confirmado.
create table if not exists customer_access_private.whatsapp_otp (
 id uuid primary key, phone text not null, purpose text not null check(purpose in ('enroll','recover')),
 device_digest text not null check(device_digest ~ '^[0-9a-f]{64}$'),
 code_digest text not null check(code_digest ~ '^[0-9a-f]{64}$'),
 auth_user_id uuid references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '10 minutes'),
 attempts integer not null default 0, consumed_at timestamptz, verified_at timestamptz
);
create index if not exists whatsapp_otp_phone_time on customer_access_private.whatsapp_otp(phone,created_at desc);
create table if not exists customer_access_private.whatsapp_verified (
 auth_user_id uuid primary key references auth.users(id) on delete cascade,
 phone text not null unique, verified_at timestamptz not null default now()
);
alter table customer_access_private.whatsapp_otp enable row level security;
alter table customer_access_private.whatsapp_verified enable row level security;
revoke all on customer_access_private.whatsapp_otp,customer_access_private.whatsapp_verified from public,anon,authenticated;
create or replace function public.customer_wa_otp_reserve(p_id uuid,p_phone text,p_purpose text,p_device text,p_code text)
returns jsonb language plpgsql set search_path='' as $$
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
   join auth.users u on u.id=v.auth_user_id where v.phone=p_phone and p.phone_e164=p_phone
   and u.raw_app_meta_data->>'account_type'='customer' and u.raw_app_meta_data->>'customer_pin_only'='true';
  eligible:=who is not null;
 end if;
 update customer_access_private.whatsapp_otp set consumed_at=now() where phone=p_phone and consumed_at is null;
 insert into customer_access_private.whatsapp_otp(id,phone,purpose,device_digest,code_digest,auth_user_id)
 values(p_id,p_phone,p_purpose,p_device,p_code,who);
 return jsonb_build_object('allowed',true,'send',eligible);
end $$;
create or replace function public.customer_wa_otp_verify(p_id uuid,p_phone text,p_purpose text,p_device text,p_code text)
returns boolean language plpgsql set search_path='' as $$
declare row customer_access_private.whatsapp_otp%rowtype;
begin
 select * into row from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or row.consumed_at is not null or row.expires_at<=now() or row.attempts>=5 or row.phone is distinct from p_phone or row.purpose is distinct from p_purpose or row.device_digest is distinct from p_device then return false; end if;
 update customer_access_private.whatsapp_otp set attempts=attempts+1 where id=p_id;
 if row.code_digest is distinct from p_code then return false; end if;
 if p_purpose='enroll' and exists(select 1 from public.customer_profiles where phone_e164=p_phone) then return false; end if;
 if p_purpose='recover' and (row.auth_user_id is null or (select count(*) from public.customer_profiles where phone_e164=p_phone)<>1 or not exists(select 1 from customer_access_private.whatsapp_verified v join public.customer_profiles p on p.auth_user_id=v.auth_user_id where v.auth_user_id=row.auth_user_id and v.phone=p_phone and p.phone_e164=p_phone)) then return false; end if;
 update customer_access_private.whatsapp_otp set consumed_at=now(),verified_at=now() where id=p_id;
 return true;
end $$;
-- Só o serviço pode registrar a confirmação após criar a identidade.
create or replace function public.customer_wa_otp_bind(p_id uuid,p_user uuid,p_device text)
returns boolean language plpgsql set search_path='' as $$
declare row customer_access_private.whatsapp_otp%rowtype;
begin
 select * into row from customer_access_private.whatsapp_otp where id=p_id for update;
 if not found or row.purpose<>'enroll' or row.auth_user_id is not null or row.verified_at is null or row.expires_at<=now() or row.device_digest is distinct from p_device then return false; end if;
 if not exists(select 1 from public.customer_profiles p join auth.users u on u.id=p.auth_user_id where p.auth_user_id=p_user and p.phone_e164=row.phone and u.raw_app_meta_data->>'customer_pin_only'='true') then return false; end if;
 insert into customer_access_private.whatsapp_verified(auth_user_id,phone) values(p_user,row.phone);
 update customer_access_private.whatsapp_otp set auth_user_id=p_user where id=p_id;
 return true;
exception when unique_violation then return false;
end $$;
revoke all on function public.customer_wa_otp_reserve(uuid,text,text,text,text),public.customer_wa_otp_verify(uuid,text,text,text,text),public.customer_wa_otp_bind(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.customer_wa_otp_reserve(uuid,text,text,text,text),public.customer_wa_otp_verify(uuid,text,text,text,text),public.customer_wa_otp_bind(uuid,uuid,text) to service_role;


-- Origem: customer-whatsapp-otp-recovery.qa.sql / blob 658d2aff683043e04767d49736c42a0d7606f341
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


-- Origem: customer-whatsapp-otp-service-grants.qa.sql / blob a098f7a8334fdf10a70049e682a23ec378462bb6
-- As RPCs OTP são SECURITY INVOKER: somente o service_role precisa acessar as tabelas privadas.
grant usage on schema customer_access_private to service_role;
grant select,insert,update,delete on customer_access_private.whatsapp_otp to service_role;
grant select,insert on customer_access_private.whatsapp_verified to service_role;
revoke all on customer_access_private.whatsapp_otp,customer_access_private.whatsapp_verified from public,anon,authenticated;


-- Origem: customer-whatsapp-otp-minimal-identity-lookup.qa.sql / blob af2d6e160ee86c4684d6bae80b4fb45238e832c7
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

-- Origem: customer-whatsapp-otp-retry-after.qa.sql / blob da9b816841173eeeeaee2acb37c0cb7f61dd3f42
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