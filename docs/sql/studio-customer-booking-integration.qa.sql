-- Somente Studio QA, com claims simuladas e rollback. Nenhum login real é alterado.
begin;
do $qa$
declare
 o uuid:='4afef104-cde8-4cd0-9111-c21b2af20c67'; b uuid:='5f35c59d-3085-4230-974c-0d4543606b70';
 p uuid:='9bdbac3a-8cb1-4839-ac68-a0f81ab70f28'; s uuid:='4f7506a3-69e2-420d-948f-3bf7ee7cd1fb';
 u uuid:=gen_random_uuid(); professional_user uuid; owner_user uuid; h uuid; a uuid; a_guest uuid; start_at timestamptz; next_start timestamptz; professional_meta jsonb;
begin
 if not exists(select 1 from public.organizations where id=o and lower(name) like '%fadas teste%') then raise exception 'Somente Studio QA';end if;
 select p0.profile_id,u0.raw_app_meta_data into professional_user,professional_meta from public.professionals p0 join auth.users u0 on u0.id=p0.profile_id where p0.org_id=o and p0.id=p and p0.access_enabled and p0.active;
 select user_id into owner_user from public.org_memberships where org_id=o and status='active' and role='owner' limit 1;
 if professional_user is null or owner_user is null then raise exception 'Papéis QA indisponíveis';end if;
 insert into auth.users(id,email,raw_app_meta_data) values(u,'qa-'||u||'@example.invalid','{"account_type":"customer"}');
 insert into public.customer_profiles(auth_user_id,full_name,phone_e164,birth_date) values(u,'Cliente smoke QA','+5567999990001','2000-01-01') on conflict(auth_user_id) do nothing;
 perform set_config('request.jwt.claim.sub',u::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 select x.starts_at into start_at from generate_series(current_date+1,current_date+7,'1 day') d cross join lateral public.get_customer_available_slots(o,b,s,d::date,p,15) x order by x.starts_at limit 1;
 if start_at is null then raise exception 'Studio QA sem horários';end if;
 select x.hold_id into h from public.create_customer_appointment_hold_with_coupon(o,b,p,s,start_at,null) x;
 a:=public.confirm_customer_appointment_hold_with_coupon(h);
 if not exists(select 1 from public.get_my_customer_appointments_detail() x where x.appointment_id=a) then raise exception 'Agenda cliente não retornou reserva';end if;
 select x.starts_at into next_start from generate_series(current_date+1,current_date+7,'1 day') d cross join lateral public.get_customer_available_slots(o,b,s,d::date,p,15) x where x.starts_at>start_at order by x.starts_at limit 1;
 if next_start is null then raise exception 'Studio QA sem segundo horário';end if;
 select x.hold_id into h from public.create_customer_appointment_hold_with_coupon(o,b,p,s,next_start,null) x;
 a_guest:=public.confirm_customer_guest_booking(h,'Convidado smoke QA','+5567999990002');
 if not exists(select 1 from public.get_my_guest_bookings() x where x.appointment_id=a_guest) then raise exception 'Agenda de terceiros não retornou reserva';end if;
 execute 'reset role';
 -- Sem a geração atual no JWT, o profissional precisa ser bloqueado.
 perform set_config('request.jwt.claim.sub',professional_user::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',professional_user,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if professional_meta ? 'professional_password_generation' and exists(select 1 from public.appointments where org_id=o and id in (a,a_guest)) then raise exception 'JWT sem geração atual recebeu acesso';end if;
 execute 'reset role';
 -- Simula exclusivamente as claims de um login profissional válido, sem emitir JWT.
 perform set_config('request.jwt.claims',jsonb_build_object('sub',professional_user,'role','authenticated','app_metadata',professional_meta)::text,true);
 execute 'set local role authenticated';
 if (select count(*) from public.appointments where org_id=o and professional_id=p and branch_id=b and id in (a,a_guest))<>2 then raise exception 'App profissional não enxerga os dois atendimentos';end if;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',owner_user::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_user,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if (select count(*) from public.appointments where org_id=o and branch_id=b and id in (a,a_guest))<>2 then raise exception 'Painel não enxerga os dois atendimentos';end if;
 execute 'reset role';
end;$qa$;
rollback;
select 'Reservas própria e convidado, RLS profissional, painel e bloqueio de claims antigas aprovados' resultado;
