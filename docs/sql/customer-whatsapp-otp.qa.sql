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
