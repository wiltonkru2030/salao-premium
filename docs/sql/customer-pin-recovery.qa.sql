-- QA: executar os quatro rascunhos anteriores na mesma transação e reverter.
do $test$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 old_device bytea:=decode(repeat('01',32),'hex'); new_device bytea:=decode(repeat('02',32),'hex');
 old_token bytea:=decode(repeat('03',32),'hex'); new_token bytea:=decode(repeat('04',32),'hex');
 wrong_token bytea:=decode(repeat('05',32),'hex'); verifier bytea:=decode(repeat('06',32),'hex'); salt bytea:=decode(repeat('07',16),'hex');
 r uuid;
begin
 insert into auth.users(id,email) values(u,'qa-'||u||'@example.invalid'),(v,'qa-'||v||'@example.invalid');
 insert into public.customer_profiles(auth_user_id,full_name) values(u,'Cliente QA'),(v,'Outro QA') on conflict(auth_user_id) do nothing;
 insert into customer_access_private.activation_requests(auth_user_id,activation_digest,device_digest,purpose,expires_at)
 values(u,old_token,old_device,'enroll',statement_timestamp()+interval '5 minutes'),(u,new_token,new_device,'recover',statement_timestamp()+interval '5 minutes'),(u,wrong_token,old_device,'recover',statement_timestamp()+interval '5 minutes');
 if customer_access_private.enroll_device(u,old_token,old_device,verifier,salt) is null then raise exception 'enroll failed'; end if;
 if customer_access_private.recover_device(v,new_token,new_device,verifier,salt) is not null then raise exception 'wrong user'; end if;
 if customer_access_private.recover_device(u,wrong_token,old_device,verifier,salt) is not null then raise exception 'duplicate device'; end if;
 if exists(select 1 from customer_access_private.devices where auth_user_id=u and revoked_at is not null) then raise exception 'failed recover revoked device'; end if;
 r:=customer_access_private.recover_device(u,new_token,new_device,verifier,salt);
 if r is null then raise exception 'recover failed'; end if;
 if not exists(select 1 from customer_access_private.devices where auth_user_id=u and device_digest=old_device and revoked_at is not null) then raise exception 'old device still active'; end if;
 if (select count(*) from customer_access_private.devices where auth_user_id=u and revoked_at is null)<>1 then raise exception 'incorrect active device count'; end if;
 if customer_access_private.recover_device(u,new_token,new_device,verifier,salt) is not null then raise exception 'replay accepted'; end if;
 if has_function_privilege('anon','customer_access_private.recover_device(uuid,bytea,bytea,bytea,bytea)','EXECUTE') or has_function_privilege('authenticated','customer_access_private.recover_device(uuid,bytea,bytea,bytea,bytea)','EXECUTE') then raise exception 'function exposed'; end if;
end;
$test$;
