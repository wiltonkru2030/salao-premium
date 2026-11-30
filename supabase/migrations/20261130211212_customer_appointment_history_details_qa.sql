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
