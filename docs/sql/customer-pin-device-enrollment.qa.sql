-- Executar com os três rascunhos na mesma transação QA; finalizar com ROLLBACK.
do $test$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 token bytea:=decode(repeat('ab',32),'hex'); token2 bytea:=decode(repeat('ef',32),'hex');
 d bytea:=decode(repeat('cd',32),'hex');
 verifier bytea:=decode(repeat('01',32),'hex'); salt bytea:=decode(repeat('02',16),'hex');
 device_id uuid;
begin
 insert into auth.users(id,email) values(u,'qa-'||u||'@example.invalid'),(v,'qa-'||v||'@example.invalid');
 insert into public.customer_profiles(auth_user_id,full_name) values(u,'Cliente QA'),(v,'Outro QA') on conflict(auth_user_id) do nothing;
 insert into customer_access_private.activation_requests(auth_user_id,activation_digest,device_digest,purpose,expires_at)
 values(u,token,d,'enroll',statement_timestamp()+interval '5 minutes'),(v,token2,d,'enroll',statement_timestamp()+interval '5 minutes');
 if customer_access_private.enroll_device(v,token,d,verifier,salt) is not null then raise exception 'wrong identity accepted'; end if;
 if customer_access_private.enroll_device(u,token,d,verifier,null) is not null then raise exception 'invalid verifier accepted'; end if;
 device_id:=customer_access_private.enroll_device(u,token,d,verifier,salt);
 if device_id is null then raise exception 'valid enrollment denied'; end if;
 if not exists(select 1 from customer_access_private.devices where id=device_id and auth_user_id=u and device_digest=d) then raise exception 'wrong enrollment'; end if;
 if customer_access_private.enroll_device(u,token,d,verifier,salt) is not null then raise exception 'replay accepted'; end if;
 if customer_access_private.enroll_device(v,token2,d,verifier,salt) is not null then raise exception 'duplicate device accepted'; end if;
 if exists(select 1 from customer_access_private.activation_requests where activation_digest=token2 and consumed_at is not null) then raise exception 'failed enrollment consumed activation'; end if;
 if has_table_privilege('anon','customer_access_private.devices','SELECT') or has_table_privilege('authenticated','customer_access_private.devices','SELECT') then raise exception 'device data exposed'; end if;
 if has_function_privilege('anon','customer_access_private.enroll_device(uuid,bytea,bytea,bytea,bytea)','EXECUTE') or has_function_privilege('authenticated','customer_access_private.enroll_device(uuid,bytea,bytea,bytea,bytea)','EXECUTE') then raise exception 'function exposed'; end if;
end;
$test$;
