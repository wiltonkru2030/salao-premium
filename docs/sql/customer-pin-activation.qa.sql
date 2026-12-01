-- QA: executar os dois rascunhos anteriores e este bloco em uma transação revertida.
do $test$
declare
 u uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid();
 token bytea:=decode(repeat('ab',32),'hex');
 device bytea:=decode(repeat('cd',32),'hex');
 expired bytea:=decode(repeat('ef',32),'hex');
 revoked bytea:=decode(repeat('01',32),'hex');
begin
 insert into auth.users(id,email) values(u,'qa-'||u||'@example.invalid'),(other_user,'qa-'||other_user||'@example.invalid');
 insert into public.customer_profiles(auth_user_id,full_name) values(u,'Cliente QA'),(other_user,'Outro QA') on conflict(auth_user_id) do nothing;
 insert into customer_access_private.activation_requests(auth_user_id,activation_digest,device_digest,purpose,expires_at)
 values(u,token,device,'enroll',statement_timestamp()+interval '5 minutes');
 if customer_access_private.consume_activation(other_user,token,device,'enroll') then raise exception 'wrong identity accepted'; end if;
 if customer_access_private.consume_activation(u,token,decode(repeat('02',32),'hex'),'enroll') then raise exception 'wrong device accepted'; end if;
 if customer_access_private.consume_activation(u,token,device,'recover') then raise exception 'wrong purpose accepted'; end if;
 if not customer_access_private.consume_activation(u,token,device,'enroll') then raise exception 'valid activation denied'; end if;
 if customer_access_private.consume_activation(u,token,device,'enroll') then raise exception 'replay accepted'; end if;
 insert into customer_access_private.activation_requests(auth_user_id,activation_digest,device_digest,purpose,created_at,expires_at)
 values(u,expired,device,'enroll',statement_timestamp()-interval '10 minutes',statement_timestamp()-interval '1 minute');
 if customer_access_private.consume_activation(u,expired,device,'enroll') then raise exception 'expired activation accepted'; end if;
 insert into customer_access_private.activation_requests(auth_user_id,activation_digest,device_digest,purpose,expires_at,revoked_at)
 values(u,revoked,device,'recover',statement_timestamp()+interval '5 minutes',statement_timestamp());
 if customer_access_private.consume_activation(u,revoked,device,'recover') then raise exception 'revoked activation accepted'; end if;
 if has_table_privilege('anon','customer_access_private.activation_requests','SELECT') or has_table_privilege('authenticated','customer_access_private.activation_requests','SELECT') then raise exception 'activation data exposed'; end if;
 if has_function_privilege('anon','customer_access_private.consume_activation(uuid,bytea,bytea,text)','EXECUTE') or has_function_privilege('authenticated','customer_access_private.consume_activation(uuid,bytea,bytea,text)','EXECUTE') then raise exception 'function exposed'; end if;
end;
$test$;
