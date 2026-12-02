do $test$
declare u uuid:=gen_random_uuid(); d text:=repeat('01',32); n text:=repeat('02',32); v text:=repeat('03',32); s text:=repeat('04',16); k text:=repeat('05',32); k2 text:=repeat('06',32);
begin
 insert into auth.users(id,email,raw_app_meta_data) values(u,'qa-'||u||'@example.invalid','{"account_type":"customer"}');
 insert into public.customer_profiles(auth_user_id,full_name) values(u,'QA cliente') on conflict(auth_user_id) do nothing;
 if not public.customer_pin_service_enroll(u,d,v,s,k) then raise exception 'enrollment failed'; end if;
 if public.customer_pin_service_enroll(u,n,v,s,k2) then raise exception 'duplicate enrollment'; end if;
 if public.customer_pin_service_device(d)->>'userId'<>u::text then raise exception 'mapping wrong'; end if;
 if public.customer_pin_service_recovery_owner(k)<>u then raise exception 'recovery mapping wrong'; end if;
 if not public.customer_pin_service_recover(u,k,n,v,s,k2) then raise exception 'recovery failed'; end if;
 if public.customer_pin_service_device(d)->>'revoked'<>'true' then raise exception 'old device active'; end if;
 if public.customer_pin_service_recovery_owner(k) is not null then raise exception 'old code active'; end if;
 if has_function_privilege('anon','public.customer_pin_service_secret()','EXECUTE') or has_function_privilege('authenticated','public.customer_pin_service_secret()','EXECUTE') or has_function_privilege('anon','public.customer_pin_service_device(text)','EXECUTE') or has_function_privilege('authenticated','public.customer_pin_service_recover(uuid,text,text,text,text,text)','EXECUTE') then raise exception 'public exposure'; end if;
 if exists(select 1 from public.org_memberships where user_id=u) then raise exception 'client created tenant'; end if;
end;$test$;
