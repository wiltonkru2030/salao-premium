-- Confirmação conjunta: utiliza as mesmas reservas, validações de agenda e resgates da cliente.
create table private.customer_group_booking_requests (
 auth_user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, payload jsonb not null, result jsonb not null,
 created_at timestamptz not null default now(), primary key(auth_user_id,request_id)
);
alter table private.customer_group_booking_requests enable row level security;
revoke all on private.customer_group_booking_requests from public,anon,authenticated;
create function private.book_customer_service_group(p_org_id uuid,p_branch_id uuid,p_request_id uuid,p_items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_payload jsonb; v_prior private.customer_group_booking_requests%rowtype;
 v_item record; v_coupon uuid; v_pro uuid; v_hold record; v_id uuid; v_group uuid;
 v_customer uuid; v_result jsonb; v_ids uuid[]:='{}'; v_total numeric:=0; v_minutes integer:=0;
 v_start timestamptz; v_end timestamptz; v_zone text; v_day date; v_price numeric; v_duration integer;
begin
 if v_user is null then raise exception 'Entre na sua conta.' using errcode='42501';end if;
 if p_org_id is null or p_branch_id is null or p_request_id is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Seleção inválida.' using errcode='22023';end if;
 if jsonb_array_length(p_items) not between 2 and 5 or octet_length(p_items::text)>12000 then raise exception 'Selecione de dois a cinco serviços.' using errcode='22023';end if;
 v_payload:=jsonb_build_object('org',p_org_id,'branch',p_branch_id,'items',p_items);
 perform pg_advisory_xact_lock(hashtextextended('customer-group:'||v_user::text,0));
 select * into v_prior from private.customer_group_booking_requests where auth_user_id=v_user and request_id=p_request_id;
 if found then
  if v_prior.payload<>v_payload then raise exception 'A solicitação já foi utilizada para outra seleção.' using errcode='22023';end if;
  return v_prior.result;
 end if;
 if not exists(select 1 from public.customer_profiles p where p.auth_user_id=v_user and p.birth_date is not null and p.phone_e164 is not null and length(btrim(p.full_name))>=2 and lower(btrim(p.full_name))<>'cliente') then raise exception 'Complete seu cadastro.' using errcode='22023';end if;
 select o.timezone into v_zone from public.organizations o join public.salon_public_profiles sp on sp.org_id=o.id and sp.is_published join public.branch_public_profiles bp on bp.org_id=o.id and bp.branch_id=p_branch_id and bp.is_published join public.branches b on b.org_id=o.id and b.id=bp.branch_id and b.active where o.id=p_org_id;
 if not found then raise exception 'Unidade indisponível.' using errcode='22023';end if;
 if exists(select 1 from public.customer_tenant_memberships m where m.org_id=p_org_id and m.auth_user_id=v_user and m.status='suspended') or exists(select 1 from public.customer_account_customers l join public.customers c on c.org_id=l.org_id and c.id=l.customer_id where l.org_id=p_org_id and l.auth_user_id=v_user and not c.active) then raise exception 'Acesso a este salão indisponível.' using errcode='42501';end if;
 -- Ordem de bloqueio igual à reserva com cupom: cupons, depois profissionais.
 for v_coupon in select distinct c.id from jsonb_to_recordset(p_items) x(coupon_code text) join public.salon_coupons c on c.org_id=p_org_id and c.code=upper(btrim(x.coupon_code)) order by c.id loop
  perform 1 from public.salon_coupons c where c.id=v_coupon for update;
 end loop;
 for v_pro in select distinct x.professional_id from jsonb_to_recordset(p_items) x(professional_id uuid) where x.professional_id is not null order by x.professional_id loop
  perform pg_advisory_xact_lock(hashtextextended(p_org_id::text||':'||v_pro::text,0));
 end loop;
 if (select count(distinct x.service_id) from jsonb_to_recordset(p_items) x(service_id uuid))<>jsonb_array_length(p_items) then raise exception 'Selecione serviços distintos.' using errcode='22023';end if;
 for v_item in select * from jsonb_to_recordset(p_items) x(service_id uuid,professional_id uuid,starts_at timestamptz,expected_duration integer,expected_price numeric,coupon_code text) order by starts_at,service_id loop
  if v_item.service_id is null or v_item.professional_id is null or v_item.starts_at is null or v_item.expected_duration is null or v_item.expected_price is null or v_item.expected_price<0 or v_item.starts_at<=now() then raise exception 'Confira os horários e valores selecionados.' using errcode='22023';end if;
  select s.duration_minutes,s.price into v_duration,v_price from public.services s where s.org_id=p_org_id and s.id=v_item.service_id and s.active and (s.branch_id is null or s.branch_id=p_branch_id) for share;
  if not found or v_duration<>v_item.expected_duration then raise exception 'A duração do serviço mudou. Atualize a seleção.' using errcode='22023';end if;
  v_start:=v_item.starts_at;
  if v_day is null then v_day:=(v_start at time zone v_zone)::date;end if;
  if (v_start at time zone v_zone)::date<>v_day or (v_end is not null and v_start<v_end) then raise exception 'Os serviços devem ocorrer no mesmo dia e sem sobreposição.' using errcode='22023';end if;
  v_end:=v_start+make_interval(mins=>v_duration);
  if exists(select 1 from public.appointments a join public.customer_account_customers l on l.org_id=a.org_id and l.customer_id=a.customer_id where l.auth_user_id=v_user and a.status not in ('cancelled','no_show') and a.starts_at<v_end and a.ends_at>v_start) then raise exception 'Você já possui atendimento neste período.' using errcode='23P01';end if;
  select * into v_hold from private.create_customer_appointment_hold_with_coupon(p_org_id,p_branch_id,v_item.professional_id,v_item.service_id,v_start,nullif(btrim(v_item.coupon_code),''));
  if v_hold.coupon_final_amount is distinct from v_item.expected_price then raise exception 'O valor mudou. Confira novamente os serviços e cupons.' using errcode='22023';end if;
  v_id:=private.confirm_customer_appointment_hold_with_coupon(v_hold.hold_id);
  select a.customer_id,a.price into v_customer,v_price from public.appointments a where a.org_id=p_org_id and a.id=v_id;
  if v_price is distinct from v_item.expected_price then raise exception 'O valor mudou. Atualize a seleção.' using errcode='22023';end if;
  v_ids:=array_append(v_ids,v_id);v_total:=v_total+v_price;v_minutes:=v_minutes+v_duration;
 end loop;
 insert into public.appointment_groups(org_id,branch_id,customer_id,created_by) values(p_org_id,p_branch_id,v_customer,v_user) returning id into v_group;
 update public.appointments set appointment_group_id=v_group where org_id=p_org_id and id=any(v_ids);
 v_result:=jsonb_build_object('group_id',v_group,'appointment_ids',to_jsonb(v_ids),'total',v_total,'duration_minutes',v_minutes);
 insert into private.customer_group_booking_requests(auth_user_id,request_id,payload,result) values(v_user,p_request_id,v_payload,v_result);
 return v_result;
end $$;
create function public.book_customer_service_group(p_org_id uuid,p_branch_id uuid,p_request_id uuid,p_items jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.book_customer_service_group($1,$2,$3,$4)$$;
revoke all on function private.book_customer_service_group(uuid,uuid,uuid,jsonb),public.book_customer_service_group(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function private.book_customer_service_group(uuid,uuid,uuid,jsonb),public.book_customer_service_group(uuid,uuid,uuid,jsonb) to authenticated;
