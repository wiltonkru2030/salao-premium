-- Executar exclusivamente em QA. Todos os dados fictícios são revertidos.
begin;
do $qa$
declare o uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t date:=current_date+2; slug text:='qa-'||gen_random_uuid()::text; owner_id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(owner_id,'qa-'||owner_id||'@example.invalid');
 insert into public.profiles(id,full_name) values(owner_id,'QA owner') on conflict(id) do nothing;
 insert into public.organizations(id,name,timezone) values(o,'QA grants','America/Campo_Grande');
 insert into public.branches(id,org_id,name,is_main) values(b,o,'QA matriz',true);
 insert into public.org_memberships(org_id,user_id,role,status) values(o,owner_id,'owner','active');
 insert into public.professionals(id,org_id,branch_id,name,active,access_enabled) values(p,o,b,'QA profissional',true,false);
 insert into public.services(id,org_id,name,duration_minutes,price) values(s,o,'QA serviço',30,100);
 insert into public.professional_services(org_id,professional_id,service_id) values(o,p,s);
 insert into public.branch_business_hours(org_id,branch_id,weekday,opens_at,closes_at) values(o,b,extract(dow from t)::int,'08:00','18:00');
 insert into public.professional_working_hours(org_id,professional_id,weekday,starts_at,ends_at) values(o,p,extract(dow from t)::int,'08:00','18:00');
 insert into public.salon_public_profiles(org_id,slug,display_name,is_published) values(o,slug,'QA grants vitrine',true);
 insert into public.branch_public_profiles(org_id,branch_id,city,state,is_published) values(o,b,'Três Lagoas','MS',true);
 perform set_config('request.jwt.claim.sub','',true);perform set_config('request.jwt.claims','{"role":"anon"}',true);
 execute 'set local role anon';
 if not exists(select 1 from public.search_public_salons('QA grants vitrine') x where x.org_id=o and x.branch_id=b) then raise exception 'Diretório indisponível';end if;
 if not exists(select 1 from public.get_public_salon_catalog(slug,b) x where x.service_id=s and x.professional_id=p) then raise exception 'Catálogo indisponível';end if;
 if public.get_public_salon_profile(slug,b)->>'org_id' is distinct from o::text then raise exception 'Perfil indisponível';end if;
 if not exists(select 1 from public.get_customer_available_slots(o,b,s,t,p,15)) then raise exception 'Horários indisponíveis';end if;
 begin perform 1 from public.customers;raise exception 'Leitura direta anônima';exception when insufficient_privilege then null;end;
 begin perform 1 from public.service_orders;raise exception 'Comanda acessível';exception when insufficient_privilege then null;end;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if not exists(select 1 from public.services x where x.id=s) then raise exception 'Proprietário perdeu acesso';end if;
 execute 'reset role';
end $qa$;
select 'Vitrine, catálogo, disponibilidade, bloqueio anônimo e acesso proprietário aprovados' resultado;
rollback;