-- Rascunho QA: recuperação somente após prova de identidade e ativação recover.
-- Revoga os dispositivos anteriores e inscreve o novo em uma transação.
-- Serializa operações da identidade com lock de linha no perfil.
create function customer_access_private.recover_device(
 p_user uuid,p_activation bytea,p_device bytea,p_verifier bytea,p_salt bytea
) returns uuid language plpgsql security invoker set search_path=''
as $$
declare v_id uuid;
begin
 if p_user is null or p_verifier is null or octet_length(p_verifier)<>32 or p_salt is null or octet_length(p_salt)<>16 then return null; end if;
 perform 1 from public.customer_profiles where auth_user_id=p_user for update;
 if not found then return null; end if;
 if not customer_access_private.consume_activation(p_user,p_activation,p_device,'recover') then return null; end if;
 update customer_access_private.devices set revoked_at=clock_timestamp()
 where auth_user_id=p_user and revoked_at is null;
 insert into customer_access_private.devices(auth_user_id,device_digest,pin_verifier,pin_salt)
 values(p_user,p_device,p_verifier,p_salt) returning id into v_id;
 update customer_access_private.activation_requests set revoked_at=clock_timestamp()
 where auth_user_id=p_user and consumed_at is null and revoked_at is null;
 return v_id;
exception when unique_violation then return null;
end;
$$;
revoke all on function customer_access_private.recover_device(uuid,bytea,bytea,bytea,bytea) from public,anon,authenticated,service_role;
-- Revogação dos refresh tokens Auth existentes depende de serviço Auth autorizado.
