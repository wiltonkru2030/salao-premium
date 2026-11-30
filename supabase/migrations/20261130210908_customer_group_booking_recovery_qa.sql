-- Consulta e encerramento de confirmação incerta, serializados com a RPC de agendamento.
create function private.resolve_customer_group_booking(p_request_id uuid,p_abandon boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
 if v_user is null then raise exception 'Entre na sua conta.' using errcode='42501';end if;
 if p_request_id is null or p_abandon is null then raise exception 'Solicitação inválida.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('customer-group:'||v_user::text,0));
 select r.result into v_result from private.customer_group_booking_requests r where r.auth_user_id=v_user and r.request_id=p_request_id;
 if found then
  if v_result->>'abandoned'='true' then return jsonb_build_object('status','abandoned');end if;
  return jsonb_build_object('status','confirmed','booking',v_result);
 end if;
 if not p_abandon then return jsonb_build_object('status','not_found');end if;
 -- A chave fica inutilizável para uma requisição atrasada; não cancela agendamentos confirmados.
 insert into private.customer_group_booking_requests(auth_user_id,request_id,payload,result)
 values(v_user,p_request_id,'{}'::jsonb,'{"abandoned":true}'::jsonb);
 return jsonb_build_object('status','abandoned');
end $$;
create function public.resolve_customer_group_booking(p_request_id uuid,p_abandon boolean default false) returns jsonb
language sql security invoker set search_path='' as $$select private.resolve_customer_group_booking($1,$2)$$;
revoke all on function private.resolve_customer_group_booking(uuid,boolean),public.resolve_customer_group_booking(uuid,boolean) from public,anon,authenticated;
grant execute on function private.resolve_customer_group_booking(uuid,boolean),public.resolve_customer_group_booking(uuid,boolean) to authenticated;
comment on function public.resolve_customer_group_booking(uuid,boolean) is 'Consulta apenas a própria solicitação. Encerramento de chave ausente impede confirmação atrasada, sem cancelar reservas existentes.';
