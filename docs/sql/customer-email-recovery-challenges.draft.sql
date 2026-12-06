-- QA: desafios privados de e-mail. Não envia mensagens, não emite sessões.
-- O gateway deve comprovar sessão recente e PIN/aparelho para verify_email.
-- Para recover_pin, deve resolver somente um método previamente verificado,
-- sem revelar a existência da conta, e gerar um digest HMAC com segredo do servidor.
alter table customer_access_private.recovery_email_challenges
 add column attempts smallint not null default 0 check(attempts between 0 and 5);
grant select,insert,update on customer_access_private.recovery_email_challenges to service_role;
grant select,insert,update on customer_access_private.recovery_emails to service_role;

create function public.customer_email_challenge_reserve(
 p_id uuid,p_user uuid,p_purpose text,p_email text,p_device text,p_digest text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare ts timestamptz; rev uuid; n int; first_ts timestamptz; last_ts timestamptz; retry_at timestamptz; global_n int; global_first timestamptz;
begin
 if p_id is null or p_user is null or p_purpose is null or p_purpose not in ('verify_email','recover_pin')
 or p_email is null or p_email<>lower(btrim(p_email)) or char_length(p_email) not between 3 and 254
 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or p_email like '%@customer.invalid'
 or p_device is null or p_device !~ '^[0-9a-f]{64}$' or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then
 return jsonb_build_object('allowed',false); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('sp-email-recovery-global',0));
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found or not customer_access_private.wa_customer_eligible(p_user) then return jsonb_build_object('allowed',false); end if;
 if p_purpose='recover_pin' then
 select revision into rev from customer_access_private.recovery_emails where auth_user_id=p_user and email_normalized=p_email;
 if rev is null then return jsonb_build_object('allowed',false); end if;
 end if;
 ts:=clock_timestamp();
 select count(*),min(issued_at),max(issued_at) into n,first_ts,last_ts from customer_access_private.recovery_email_challenges
 where (auth_user_id=p_user or email_normalized=p_email) and issued_at>ts-interval '1 hour';
 select count(*),min(issued_at) into global_n,global_first from customer_access_private.recovery_email_challenges where issued_at>ts-interval '1 hour';
 retry_at:=greatest(ts,coalesce(last_ts+interval '60 seconds',ts),case when n>=3 then first_ts+interval '1 hour' else ts end,case when global_n>=30 then global_first+interval '1 hour' else ts end);
 if retry_at>ts then return jsonb_build_object('allowed',false,'retryAfter',greatest(1,ceil(extract(epoch from retry_at-ts))::int)); end if;
 update customer_access_private.recovery_email_challenges set revoked_at=ts
 where auth_user_id=p_user and purpose=p_purpose and consumed_at is null and revoked_at is null;
 insert into customer_access_private.recovery_email_challenges(id,auth_user_id,purpose,email_normalized,token_digest,device_digest,method_revision,issued_at,expires_at)
 values(p_id,p_user,p_purpose,p_email,decode(p_digest,'hex'),decode(p_device,'hex'),rev,ts,ts+interval '10 minutes');
 return jsonb_build_object('allowed',true,'retryAfter',60,'expiresIn',600);
exception when unique_violation then return jsonb_build_object('allowed',false);
end $$;

-- Validação e registro do e-mail na mesma transação. Não existe RPC genérica
-- que consuma um desafio de recuperação PIN sem aplicar a redefinição.
create function public.customer_email_confirm(
 p_id uuid,p_user uuid,p_device text,p_digest text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare ch customer_access_private.recovery_email_challenges%rowtype; ts timestamptz;
begin
 if p_id is null or p_user is null or p_device is null or p_device !~ '^[0-9a-f]{64}$' or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then return false; end if;
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found or not customer_access_private.wa_customer_eligible(p_user) then return false; end if;
 select * into ch from customer_access_private.recovery_email_challenges where id=p_id and auth_user_id=p_user for update;
 ts:=clock_timestamp();
 if not found or ch.purpose<>'verify_email' or ch.consumed_at is not null or ch.revoked_at is not null or ch.expires_at<=ts or ch.attempts>=5 or ch.device_digest<>decode(p_device,'hex') then return false; end if;
 update customer_access_private.recovery_email_challenges set attempts=attempts+1 where id=p_id;
 if ch.token_digest<>decode(p_digest,'hex') then return false; end if;
 insert into customer_access_private.recovery_emails(auth_user_id,email_normalized,verified_at)
 values(p_user,ch.email_normalized,ts)
 on conflict(auth_user_id) do update set email_normalized=excluded.email_normalized,verified_at=excluded.verified_at,revision=gen_random_uuid();
 update customer_access_private.recovery_email_challenges set consumed_at=ts where id=p_id;
 update customer_access_private.recovery_email_challenges set revoked_at=ts
 where auth_user_id=p_user and id<>p_id and consumed_at is null and revoked_at is null;
 return true;
exception when unique_violation then return false;
end $$;

revoke all on function public.customer_email_challenge_reserve(uuid,uuid,text,text,text,text),public.customer_email_confirm(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.customer_email_challenge_reserve(uuid,uuid,text,text,text,text),public.customer_email_confirm(uuid,uuid,text,text) to service_role;
