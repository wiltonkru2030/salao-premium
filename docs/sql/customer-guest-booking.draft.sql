-- Homologação: reserva individual para outra pessoa sem vincular a identidade do convidado.
-- Nenhum acesso ao histórico de terceiros por telefone. O vínculo é somente com o agendamento criado.
create table private.customer_guest_bookings(
 appointment_id uuid primary key references public.appointments(id) on delete cascade,
 booked_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table private.customer_guest_bookings enable row level security;
revoke all on private.customer_guest_bookings from public,anon,authenticated;
create index customer_guest_bookings_booker_idx on private.customer_guest_bookings(booked_by);

create function private.confirm_customer_guest_booking(p_hold_id uuid,p_name text,p_phone text) returns uuid
language plpgsql security definer set search_path=''
as $$
declare
 u uuid:=auth.uid(); h public.appointment_holds%rowtype;
 profile public.customer_profiles%rowtype;
 guest_name text:=btrim(regexp_replace(coalesce(p_name,''),'[[:space:]]+',' ','g'));
 guest_customer uuid; appointment uuid; service_name text; professional_name text; price numeric;
begin
 if u is null then raise exception 'Entre na sua conta.' using errcode='42501';end if;
 if length(guest_name) not between 2 and 120 or p_phone is null or p_phone !~ '^\+55[1-9][0-9]9[0-9]{8}$' then raise exception 'Dados do convidado inválidos.' using errcode='22023';end if;
 select * into h from public.appointment_holds where id=p_hold_id and auth_user_id=u for update;
 if not found then raise exception 'Reserva indisponível.' using errcode='42501';end if;
 if exists(select 1 from public.customer_tenant_memberships where org_id=h.org_id and auth_user_id=u and status='suspended') then raise exception 'Acesso suspenso.' using errcode='42501';end if;
 if h.status='confirmed' then
   if exists(select 1 from private.customer_guest_bookings g where g.appointment_id=h.confirmed_appointment_id and g.booked_by=u) then return h.confirmed_appointment_id;end if;
   raise exception 'Reserva já confirmada.' using errcode='22023';
 end if;
 if h.status<>'active' or h.expires_at<=clock_timestamp() or h.starts_at<=clock_timestamp() then raise exception 'Reserva expirada.' using errcode='22023';end if;
 select * into profile from public.customer_profiles where auth_user_id=u;
 if not found or length(btrim(coalesce(profile.full_name,'')))<2 then raise exception 'Complete seu perfil.' using errcode='22023';end if;
 select s.name,s.price,p.name into service_name,price,professional_name
 from public.services s join public.professionals p on p.org_id=s.org_id and p.id=h.professional_id
 where s.org_id=h.org_id and s.id=h.service_id and s.active and (s.branch_id is null or s.branch_id=h.branch_id)
 and p.active and (p.branch_id is null or p.branch_id=h.branch_id);
 if not found then raise exception 'Serviço indisponível.' using errcode='22023';end if;
 -- Cadastro local novo; não busca telefone, não reivindica perfil e não cria vínculo Auth.
 insert into public.customers(org_id,branch_id,name,phone,active)
 values(h.org_id,h.branch_id,guest_name,p_phone,true) returning id into guest_customer;
 insert into public.appointments(org_id,branch_id,customer_id,professional_id,service_id,customer_name,customer_phone,
 service_name,professional_name,starts_at,ends_at,status,price,booking_source,created_by,created_by_name,appointment_hold_id)
 values(h.org_id,h.branch_id,guest_customer,h.professional_id,h.service_id,guest_name,p_phone,service_name,professional_name,h.starts_at,h.ends_at,'scheduled',
 case when h.coupon_id is not null then h.coupon_final_amount else price end,'customer',u,profile.full_name,h.id)
 returning id into appointment;
 insert into private.customer_guest_bookings(appointment_id,booked_by) values(appointment,u);
 update public.appointment_holds set status='confirmed',confirmed_appointment_id=appointment,updated_at=now() where id=h.id;
 if h.coupon_id is not null then
 update public.customer_coupon_redemptions set status='redeemed',appointment_id=appointment,redeemed_at=now(),updated_at=now()
 where hold_id=h.id and auth_user_id=u and status='reserved';
 end if;
 insert into public.audit_logs(org_id,actor_id,action,entity_type,entity_id,metadata)
 values(h.org_id,u,'customer_appointment_confirmed','appointments',appointment,jsonb_build_object('hold_id',h.id,'for_guest',true));
 insert into public.customer_notifications(auth_user_id,org_id,appointment_id,kind,title,body)
 values(u,h.org_id,appointment,'appointment_created','Agendamento registrado','O horário para outra pessoa foi registrado.');
 return appointment;
end;$$;
revoke all on function private.confirm_customer_guest_booking(uuid,text,text) from public,anon,authenticated;
grant execute on function private.confirm_customer_guest_booking(uuid,text,text) to authenticated;

create function public.confirm_customer_guest_booking(p_hold_id uuid,p_name text,p_phone text) returns uuid
language sql security invoker set search_path=''
as $$select private.confirm_customer_guest_booking(p_hold_id,p_name,p_phone)$$;
revoke all on function public.confirm_customer_guest_booking(uuid,text,text) from public,anon,authenticated;
grant execute on function public.confirm_customer_guest_booking(uuid,text,text) to authenticated;

-- Lista apenas reservas específicas efetuadas pela identidade atual, sem expor contatos.
create function private.get_my_guest_bookings() returns table(
 appointment_id uuid,salon_name text,branch_name text,service_name text,professional_name text,starts_at timestamptz,ends_at timestamptz,
 status text,price numeric,created_at timestamptz,org_id uuid,appointment_group_id uuid,booking_source text,creator_label text,timezone text,guest_name text
) language sql stable security definer set search_path=''
as $$
 select a.id,o.name,b.name,a.service_name,a.professional_name,a.starts_at,a.ends_at,a.status,a.price,a.created_at,a.org_id,
 a.appointment_group_id,a.booking_source,a.created_by_name,o.timezone,a.customer_name
 from private.customer_guest_bookings g join public.appointments a on a.id=g.appointment_id
 join public.organizations o on o.id=a.org_id left join public.branches b on b.id=a.branch_id and b.org_id=a.org_id
 where auth.uid() is not null and g.booked_by=auth.uid()
 and not exists(select 1 from public.customer_tenant_memberships m where m.org_id=a.org_id and m.auth_user_id=g.booked_by and m.status='suspended')
 order by a.starts_at desc,a.id desc
$$;
revoke all on function private.get_my_guest_bookings() from public,anon,authenticated;
grant execute on function private.get_my_guest_bookings() to authenticated;
create function public.get_my_guest_bookings() returns table(
 appointment_id uuid,salon_name text,branch_name text,service_name text,professional_name text,starts_at timestamptz,ends_at timestamptz,
 status text,price numeric,created_at timestamptz,org_id uuid,appointment_group_id uuid,booking_source text,creator_label text,timezone text,guest_name text
) language sql stable security invoker set search_path=''
as $$select * from private.get_my_guest_bookings()$$;
revoke all on function public.get_my_guest_bookings() from public,anon,authenticated;
grant execute on function public.get_my_guest_bookings() to authenticated;
