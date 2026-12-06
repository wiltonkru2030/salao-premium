-- Executar somente em QA, em transação com rollback. Nenhum e-mail é enviado.
begin;
do $test$
declare u uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); alias text:='sp-'||encode(extensions.gen_random_bytes(20),'hex')||'@customer.invalid'; em text:='qa-'||u::text||'@example.invalid'; d text:=encode(extensions.gen_random_bytes(32),'hex'); other text:=encode(extensions.gen_random_bytes(32),'hex'); token text:=encode(extensions.gen_random_bytes(32),'hex'); wrong text:=encode(extensions.gen_random_bytes(32),'hex'); r jsonb;
begin
 if not public.customer_pin_service_reserve_provisioning(alias) then raise exception 'fixture provisioning'; end if;
 insert into auth.users(id,email,raw_app_meta_data) values(u,alias,'{"account_type":"customer","customer_pin_only":true}');
 insert into public.customer_profiles(auth_user_id,full_name) values(u,'QA recuperação email');
 if not customer_access_private.wa_customer_eligible(u) then raise exception 'fixture ineligible'; end if;
 if (public.customer_email_challenge_reserve(gen_random_uuid(),u,'recover_pin',em,d,token)->>'allowed')::boolean then raise exception 'unverified email allowed'; end if;
 r:=public.customer_email_challenge_reserve(ch,u,'verify_email',em,d,token);
 if r->>'allowed'<>'true' then raise exception 'reserve failed'; end if;
 if (public.customer_email_challenge_reserve(gen_random_uuid(),u,'verify_email',em,d,wrong)->>'allowed')::boolean then raise exception 'cooldown failed'; end if;
 if public.customer_email_confirm(ch,u,other,token) then raise exception 'wrong device accepted'; end if;
 if public.customer_email_confirm(ch,u,d,wrong) then raise exception 'wrong token accepted'; end if;
 if not public.customer_email_confirm(ch,u,d,token) then raise exception 'confirm failed'; end if;
 if public.customer_email_confirm(ch,u,d,token) then raise exception 'replay accepted'; end if;
 if not exists(select 1 from customer_access_private.recovery_emails where auth_user_id=u and email_normalized=em) then raise exception 'verified email missing'; end if;
 if exists(select 1 from public.org_memberships where user_id=u) then raise exception 'unexpected tenant'; end if;
end $test$;
rollback;
