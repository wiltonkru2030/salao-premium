-- Fixture sintética reversível; não toca contas existentes.
begin;
do $qa$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); a2 uuid:=gen_random_uuid(); old_slot timestamp:=(current_date+2)+time '10:00'; ts timestamptz:=old_slot at time zone 'America/Campo_Grande'; new_id uuid;
begin
 insert into auth.users(id,email) values(u,'qa-'||u||'@example.invalid'),(v,'qa-'||v||'@example.invalid');
 insert into public.profiles(id,full_name) values(u,'QA profissional'),(v,'QA outro') on conflict(id) do nothing;
 insert into public.organizations(id,name,timezone) values(o,'QA liberação agenda','America/Campo_Grande');
 insert into public.branches(id,org_id,name,is_main) values(b,o,'QA Matriz',true),(b2,o,'QA Filial',false);
 insert into public.org_memberships(org_id,user_id,role,status) values(o,u,'professional','active'),(o,v,'professional','active');
 insert into public.professionals(id,org_id,branch_id,profile_id,name,active,access_enabled) values(p,o,b,u,'QA A',true,true),(p2,o,b,v,'QA B',true,true);
 insert into public.branch_business_hours(org_id,branch_id,weekday,opens_at,closes_at) values(o,b,extract(dow from old_slot)::int,'08:00','18:00');
 insert into public.professional_working_hours(org_id,professional_id,weekday,starts_at,ends_at) values(o,p,extract(dow from old_slot)::int,'08:00','18:00'),(o,p2,extract(dow from old_slot)::int,'08:00','18:00');
 insert into public.customers(id,org_id,branch_id,name,active) values(c,o,b,'QA Cliente',true);
 insert into public.services(id,org_id,branch_id,name,duration_minutes,price) values(s,o,b,'QA Corte',30,50);
 insert into public.professional_services(org_id,professional_id,service_id) values(o,p,s),(o,p2,s);
 insert into public.appointments(id,org_id,branch_id,professional_id,customer_id,service_id,customer_name,professional_name,service_name,starts_at,ends_at,price,status) values(a,o,b,p,c,s,'QA Cliente','QA A','QA Corte',ts,ts+interval '30 min',50,'scheduled'),(a2,o,b,p2,c,s,'QA Cliente','QA B','QA Corte',ts+interval '2 hours',ts+interval '2 hours 30 min',50,'scheduled');
 perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if public.set_own_appointment_status(o,a,'confirmed')->>'status'<>'confirmed' then raise exception 'Confirmação falhou';end if;
 if (public.reschedule_own_appointment(o,a,ts,old_slot+interval '1 hour')->>'starts_at')::timestamptz is distinct from ts+interval '1 hour' then raise exception 'Reagendamento falhou';end if;
 begin perform public.set_own_appointment_status(o,a2,'cancelled');raise exception 'Alterou atendimento alheio';exception when no_data_found then null;end;
 new_id:=(public.create_own_appointment(o,a,s,old_slot+interval '3 hours')->>'id')::uuid;
 if new_id is null then raise exception 'Criação falhou';end if;
 if public.set_own_appointment_status(o,a,'cancelled')->>'status'<>'cancelled' then raise exception 'Cancelamento falhou';end if;
 execute 'reset role';
 update public.professionals set branch_id=b2 where id=p;
 execute 'set local role authenticated';
 begin perform public.set_own_appointment_status(o,new_id,'cancelled');raise exception 'Alterou unidade antiga';exception when no_data_found then null;end;
 begin perform public.create_own_appointment(o,a,s,old_slot+interval '4 hours');raise exception 'Agendou unidade antiga';exception when check_violation then null;end;
 execute 'reset role';
end $qa$;
select 'Agenda profissional: criar, confirmar, reagendar, cancelar e isolamento aprovados' resultado;
rollback;