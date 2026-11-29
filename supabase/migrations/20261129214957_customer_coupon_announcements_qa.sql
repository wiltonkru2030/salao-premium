-- Divulgação explícita por proprietário/admin; não publica campanhas antigas automaticamente.
alter table public.customer_notifications add column coupon_id uuid;
alter table public.customer_notifications add constraint customer_notice_coupon_fk foreign key(org_id,coupon_id) references public.salon_coupons(org_id,id) on delete cascade;
alter table public.customer_notifications drop constraint customer_notifications_kind;
alter table public.customer_notifications add constraint customer_notifications_kind check(kind in ('appointment_created','appointment_confirmed','appointment_cancelled','appointment_completed','appointment_rescheduled','appointment_updated','appointment_reminder','coupon_available'));
alter table public.customer_notifications add constraint customer_notice_coupon_scope check ((kind='coupon_available')=(coupon_id is not null) and (kind<>'coupon_available' or appointment_id is null));
create unique index customer_coupon_notice_once_idx on public.customer_notifications(auth_user_id,coupon_id) where kind='coupon_available';
-- Critérios de divulgação: vínculo ativo, consentimento de marketing explícito, cupom e catálogo públicos, limites de uso.
create function private.customer_coupon_notice_eligible(target_org uuid,target_coupon uuid,target_user uuid,require_consent boolean) returns boolean language sql stable security definer set search_path='' as $$
select exists(
 select 1 from public.salon_coupons c join public.salon_public_profiles sp on sp.org_id=c.org_id and sp.is_published
 join public.customer_profiles p on p.auth_user_id=target_user join auth.users u on u.id=p.auth_user_id
 where c.org_id=target_org and c.id=target_coupon and c.active and c.starts_at<=now() and c.ends_at>now()
 and (u.banned_until is null or u.banned_until<now())
 and (not require_consent or (p.preferences->>'promotions'='true' and coalesce(p.preferences->>'coupons','true')='true'))
 and exists(select 1 from public.customer_tenant_memberships m join public.customer_account_customers l on l.org_id=m.org_id and l.auth_user_id=m.auth_user_id join public.customers cust on cust.org_id=l.org_id and cust.id=l.customer_id and cust.active where m.org_id=c.org_id and m.auth_user_id=target_user and m.status='active')
 and exists(select 1 from private.get_public_salon_catalog(sp.slug,c.branch_id) cat where cat.price>=c.minimum_amount and cat.price>0 and (not exists(select 1 from public.salon_coupon_services cs where cs.org_id=c.org_id and cs.coupon_id=c.id) or exists(select 1 from public.salon_coupon_services cs where cs.org_id=c.org_id and cs.coupon_id=c.id and cs.service_id=cat.service_id)))
 and (c.usage_limit is null or (select count(*) from public.customer_coupon_redemptions r left join public.appointment_holds h on h.id=r.hold_id where r.org_id=c.org_id and r.coupon_id=c.id and (r.status='redeemed' or (r.status='reserved' and h.status='active' and h.expires_at>now())))<c.usage_limit)
 and (select count(*) from public.customer_coupon_redemptions r left join public.appointment_holds h on h.id=r.hold_id where r.org_id=c.org_id and r.coupon_id=c.id and r.auth_user_id=target_user and (r.status='redeemed' or (r.status='reserved' and h.status='active' and h.expires_at>now())))<c.usage_per_customer
)
$$;
revoke all on function private.customer_coupon_notice_eligible(uuid,uuid,uuid,boolean) from public,anon,authenticated;
create function private.announce_salon_coupon(target_org uuid,target_coupon uuid) returns integer language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
 if auth.uid() is null or not private.has_org_role(target_org,array['owner','admin']::text[]) then raise exception 'Sem permissão para divulgar cupons.' using errcode='42501';end if;
 if not exists(select 1 from public.salon_coupons c where c.org_id=target_org and c.id=target_coupon and c.active and c.starts_at<=now() and c.ends_at>now()) then raise exception 'Cupom indisponível.' using errcode='22023';end if;
 insert into public.customer_notifications(auth_user_id,org_id,coupon_id,kind,title,body)
 select m.auth_user_id,target_org,target_coupon,'coupon_available','Novo cupom disponível','Um salão vinculado divulgou uma oferta. Confira as condições e a disponibilidade.'
 from public.customer_tenant_memberships m where m.org_id=target_org and m.status='active'
 and private.customer_coupon_notice_eligible(target_org,target_coupon,m.auth_user_id,true)
 and not exists(select 1 from public.customer_notifications n where n.auth_user_id=m.auth_user_id and n.coupon_id=target_coupon and n.kind='coupon_available')
 order by m.auth_user_id limit 200
 on conflict(auth_user_id,coupon_id) where kind='coupon_available' do nothing;
 get diagnostics inserted=row_count;return inserted;
end $$;
create function public.announce_salon_coupon(target_org uuid,target_coupon uuid) returns integer language sql security invoker set search_path='' as $$select private.announce_salon_coupon($1,$2)$$;
create function private.get_my_notified_coupon(target_notification uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('code',c.code,'title',c.title,'description',c.description,'discount_type',c.discount_type,'discount_value',c.discount_value,'minimum_amount',c.minimum_amount,'max_discount_amount',c.max_discount_amount,'ends_at',c.ends_at,'salon_name',sp.display_name,'branch_name',b.name,'services',coalesce((select jsonb_agg(s.name order by s.name) from public.salon_coupon_services cs join public.services s on s.org_id=cs.org_id and s.id=cs.service_id where cs.org_id=c.org_id and cs.coupon_id=c.id and s.active),'[]'::jsonb))
from public.customer_notifications n join public.salon_coupons c on c.org_id=n.org_id and c.id=n.coupon_id join public.salon_public_profiles sp on sp.org_id=c.org_id left join public.branches b on b.org_id=c.org_id and b.id=c.branch_id
where n.id=target_notification and n.kind='coupon_available' and n.auth_user_id=auth.uid() and private.customer_coupon_notice_eligible(n.org_id,n.coupon_id,auth.uid(),false)
$$;
create function public.get_my_notified_coupon(target_notification uuid) returns jsonb language sql security invoker set search_path='' as $$select private.get_my_notified_coupon($1)$$;
revoke all on function private.announce_salon_coupon(uuid,uuid),public.announce_salon_coupon(uuid,uuid),private.get_my_notified_coupon(uuid),public.get_my_notified_coupon(uuid) from public,anon,authenticated;
grant execute on function private.announce_salon_coupon(uuid,uuid),public.announce_salon_coupon(uuid,uuid),private.get_my_notified_coupon(uuid),public.get_my_notified_coupon(uuid) to authenticated;
create or replace function private.customer_push_eligible(n public.customer_notifications,d private.customer_push_devices) returns boolean language sql stable security definer set search_path='' as $$
select n.auth_user_id=d.auth_user_id and n.created_at>=d.registered_at and n.created_at>now()-interval '30 minutes'
 and d.last_seen_at>now()-interval '30 days' and n.read_at is null
 and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.id=d.session_id and s.user_id=d.auth_user_id and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<now()))
 and exists(select 1 from public.customer_tenant_memberships m where m.org_id=n.org_id and m.auth_user_id=d.auth_user_id and m.status='active')
 and (case when n.kind='coupon_available' then private.customer_coupon_notice_eligible(n.org_id,n.coupon_id,d.auth_user_id,true) else exists(select 1 from public.customer_account_customers l join public.appointments a on a.org_id=l.org_id and a.customer_id=l.customer_id where a.id=n.appointment_id and l.auth_user_id=d.auth_user_id and l.org_id=n.org_id) end)
 and (n.kind<>'appointment_reminder' or exists(select 1 from public.appointments a where a.id=n.appointment_id and a.org_id=n.org_id and a.starts_at=n.reminder_starts_at and a.starts_at>now() and a.status in ('scheduled','confirmed')))
 and exists(select 1 from public.customer_profiles p where p.auth_user_id=d.auth_user_id and case when n.kind='coupon_available' then true when n.kind='appointment_reminder' then coalesce(p.preferences->>'reminders','true')<>'false' else coalesce(p.preferences->>'appointmentChanges','true')<>'false' end)
$$;
revoke all on function private.customer_push_eligible(public.customer_notifications,private.customer_push_devices) from public,anon,authenticated;

create or replace function private.claim_customer_push_deliveries() returns table(notification_id uuid,device_id uuid,lease_id uuid,token text,title text)
language plpgsql security definer set search_path='' as $$
begin
 insert into private.customer_push_deliveries(notification_id,device_id)
 select n.id,d.id from public.customer_notifications n join private.customer_push_devices d on d.auth_user_id=n.auth_user_id
 where n.created_at>now()-interval '30 minutes' and private.customer_push_eligible(n,d) on conflict do nothing;
 return query with candidates as (
 select q.notification_id,q.device_id from private.customer_push_deliveries q join public.customer_notifications n on n.id=q.notification_id join private.customer_push_devices d on d.id=q.device_id
 where q.sent_at is null and q.attempts<3 and (q.lease_until is null or q.lease_until<now()) and private.customer_push_eligible(n,d)
 order by n.created_at,q.notification_id limit 24 for update of q skip locked
 ), claimed as (
 update private.customer_push_deliveries q set attempts=q.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '2 minutes'
 from candidates c where q.notification_id=c.notification_id and q.device_id=c.device_id returning q.notification_id,q.device_id,q.lease_id
 )
 select c.notification_id,c.device_id,c.lease_id,d.token,case n.kind
 when 'coupon_available' then 'Novo cupom disponível' when 'appointment_created' then 'Novo agendamento' when 'appointment_confirmed' then 'Seu horário foi confirmado'
 when 'appointment_cancelled' then 'Seu agendamento foi cancelado' when 'appointment_rescheduled' then 'Seu horário foi alterado'
 when 'appointment_reminder' then 'Seu atendimento está próximo' when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
 from claimed c join private.customer_push_devices d on d.id=c.device_id join public.customer_notifications n on n.id=c.notification_id;
end $$;

create or replace function private.get_customer_push_title(target_notification uuid,target_device uuid,target_lease uuid) returns text
language sql stable security definer set search_path='' as $$
select case n.kind when 'coupon_available' then 'Novo cupom disponível' when 'appointment_created' then 'Novo agendamento' when 'appointment_confirmed' then 'Seu horário foi confirmado' when 'appointment_cancelled' then 'Seu agendamento foi cancelado' when 'appointment_rescheduled' then 'Seu horário foi alterado' when 'appointment_reminder' then 'Seu atendimento está próximo' when 'appointment_completed' then 'Atendimento concluído' else 'Agendamento atualizado' end
from private.customer_push_deliveries q join public.customer_notifications n on n.id=q.notification_id join private.customer_push_devices d on d.id=q.device_id
where q.notification_id=target_notification and q.device_id=target_device and q.lease_id=target_lease and q.lease_until>now() and q.sent_at is null and private.customer_push_eligible(n,d)
$$;
