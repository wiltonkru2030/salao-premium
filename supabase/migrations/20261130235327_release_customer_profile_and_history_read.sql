-- Consolidação aplicada somente em produção; em QA as duas funções já existem.
-- Vitrine pública por unidade: somente campos destinados à publicação e horários comerciais.
create function private.get_public_salon_profile(p_slug text,p_branch_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object(
 'org_id',sp.org_id,'branch_id',bp.branch_id,'slug',sp.slug,'display_name',sp.display_name,
 'description',sp.description,'logo_url',sp.logo_url,'cover_image_url',sp.cover_image_url,
 'public_phone',coalesce(nullif(btrim(bp.public_phone),''),nullif(btrim(sp.public_phone),'')),
 'website_url',sp.website_url,'instagram_url',sp.instagram_url,'branch_name',b.name,
 'public_address',bp.public_address,'neighborhood',bp.neighborhood,'city',bp.city,'state',bp.state,
 'business_hours',coalesce((select jsonb_agg(jsonb_build_object('weekday',h.weekday,'opens_at',h.opens_at,'closes_at',h.closes_at) order by h.weekday,h.opens_at) from public.branch_business_hours h where h.org_id=sp.org_id and h.branch_id=bp.branch_id and h.active),'[]'::jsonb)
)
from public.salon_public_profiles sp
join public.branch_public_profiles bp on bp.org_id=sp.org_id and bp.is_published
join public.branches b on b.org_id=bp.org_id and b.id=bp.branch_id and b.active
where sp.is_published and sp.slug=lower(btrim(p_slug)) and bp.branch_id=p_branch_id
$$;
create function public.get_public_salon_profile(p_slug text,p_branch_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select private.get_public_salon_profile($1,$2)$$;
revoke all on function private.get_public_salon_profile(text,uuid),public.get_public_salon_profile(text,uuid) from public,anon,authenticated;
grant execute on function private.get_public_salon_profile(text,uuid),public.get_public_salon_profile(text,uuid) to anon,authenticated;
comment on function public.get_public_salon_profile(text,uuid) is 'Vitrine pública por slug e unidade publicada; não retorna cadastro operacional, contatos privados nem informações de clientes.';

-- Metadados da agenda exclusivamente para atendimentos já autorizados pela RPC existente.
create function private.get_my_customer_appointments_detail() returns table(
 appointment_id uuid,salon_name text,branch_name text,service_name text,professional_name text,
 starts_at timestamptz,ends_at timestamptz,status text,price numeric,created_at timestamptz,
 org_id uuid,appointment_group_id uuid,booking_source text,creator_label text,timezone text
) language sql stable security definer set search_path='' as $$
 select h.appointment_id,h.salon_name,h.branch_name,h.service_name,h.professional_name,
 h.starts_at,h.ends_at,h.status,h.price,h.created_at,a.org_id,g.id,a.booking_source,
 case a.booking_source when 'salon' then h.salon_name
 when 'customer' then coalesce(nullif(btrim(a.created_by_name),''),a.customer_name)
 when 'professional' then coalesce(nullif(btrim(a.created_by_name),''),nullif(btrim(a.professional_name),'')) end,
 o.timezone
 from private.get_my_customer_appointments() h
 join public.appointments a on a.id=h.appointment_id
 join public.organizations o on o.id=a.org_id
 left join public.appointment_groups g on g.id=a.appointment_group_id and g.org_id=a.org_id and g.customer_id=a.customer_id
 where auth.uid() is not null
 order by h.starts_at desc,h.appointment_id desc
$$;
create function public.get_my_customer_appointments_detail() returns table(
 appointment_id uuid,salon_name text,branch_name text,service_name text,professional_name text,
 starts_at timestamptz,ends_at timestamptz,status text,price numeric,created_at timestamptz,
 org_id uuid,appointment_group_id uuid,booking_source text,creator_label text,timezone text
) language sql stable security invoker set search_path='' as $$select * from private.get_my_customer_appointments_detail()$$;
revoke all on function private.get_my_customer_appointments_detail(),public.get_my_customer_appointments_detail() from public,anon,authenticated;
grant execute on function private.get_my_customer_appointments_detail(),public.get_my_customer_appointments_detail() to authenticated;
