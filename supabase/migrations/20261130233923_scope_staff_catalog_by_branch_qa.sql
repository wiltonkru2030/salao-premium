-- Catálogo central é somente leitura para equipe de filial; edição local não amplia permissões.
create function private.staff_catalog_read(p_org uuid,p_branch uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.has_staff_branch_scope(p_org,p_branch) or (p_branch is null and exists(
 select 1 from public.branch_memberships m join public.branches b on b.org_id=m.org_id and b.id=m.branch_id and b.active
 where m.org_id=p_org and m.user_id=auth.uid() and private.has_org_role(p_org,array['manager','receptionist'])))
$$;
create function private.staff_professional_catalog_read(p_org uuid,p_prof uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.professionals p join public.branches b on b.org_id=p.org_id and b.active
 where p.org_id=p_org and p.id=p_prof and (p.branch_id=b.id or (p.branch_id is null and (b.is_main or b.id=any(p.additional_branch_ids)))) and private.has_staff_branch_scope(p_org,b.id))
$$;
create function private.staff_catalog_link_scope(p_org uuid,p_prof uuid,p_service uuid,p_write boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.professionals p join public.services s on s.org_id=p.org_id and s.id=p_service
 where p.org_id=p_org and p.id=p_prof and
 (case when p_write then p.branch_id is not null and private.has_staff_branch_scope(p_org,p.branch_id) and (s.branch_id is null or s.branch_id=p.branch_id)
 else private.staff_professional_catalog_read(p_org,p_prof) and private.staff_catalog_read(p_org,s.branch_id) end))
$$;
revoke all on function private.staff_catalog_read(uuid,uuid),private.staff_professional_catalog_read(uuid,uuid),private.staff_catalog_link_scope(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function private.staff_catalog_read(uuid,uuid),private.staff_professional_catalog_read(uuid,uuid),private.staff_catalog_link_scope(uuid,uuid,uuid,boolean) to authenticated;
do $migration$
declare t text; bypass text:='(not private.has_org_role(org_id,array[''manager'',''receptionist'']) or private.has_org_role(org_id,array[''owner'',''admin'']))'; read_expr text; write_expr text;
begin
 foreach t in array array['services','products','professionals','professional_services'] loop
  read_expr:=case t when 'professionals' then 'private.staff_professional_catalog_read(org_id,id)' when 'professional_services' then 'private.staff_catalog_link_scope(org_id,professional_id,service_id,false)' else 'private.staff_catalog_read(org_id,branch_id)' end;
  write_expr:=case t when 'professional_services' then 'private.staff_catalog_link_scope(org_id,professional_id,service_id,true)' else '(branch_id is not null and private.has_staff_branch_scope(org_id,branch_id))' end;
  execute format('create policy %I on public.%I as restrictive for select to authenticated using (%s or %s)',t||'_staff_catalog_read',t,bypass,read_expr);
  execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (%s or %s)',t||'_staff_catalog_insert',t,bypass,write_expr);
  execute format('create policy %I on public.%I as restrictive for update to authenticated using (%s or %s) with check (%s or %s)',t||'_staff_catalog_update',t,bypass,write_expr,bypass,write_expr);
  execute format('create policy %I on public.%I as restrictive for delete to authenticated using (%s or %s)',t||'_staff_catalog_delete',t,bypass,write_expr);
 end loop;
end $migration$;
-- Gestor local não pode alterar atribuições ou credenciais a partir de formulário de cadastro.
create function private.guard_manager_catalog_identity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not private.has_org_role(new.org_id,array['manager']) or private.has_org_role(new.org_id,array['owner','admin']) then return new;end if;
 if tg_op='UPDATE' and (new.org_id is distinct from old.org_id or new.branch_id is distinct from old.branch_id) then raise exception 'Somente proprietário ou administrador pode transferir cadastro.' using errcode='42501';end if;
 if tg_table_name='professionals' then
  if tg_op='INSERT' then
   if new.profile_id is not null or new.access_enabled or coalesce(cardinality(new.additional_branch_ids),0)>0 or new.can_manage_own_blocks or new.can_edit_own_orders then raise exception 'Permissões de acesso exigem proprietário ou administrador.' using errcode='42501';end if;
  elsif new.profile_id is distinct from old.profile_id or new.access_enabled is distinct from old.access_enabled or new.additional_branch_ids is distinct from old.additional_branch_ids or new.can_manage_own_blocks is distinct from old.can_manage_own_blocks or new.can_edit_own_orders is distinct from old.can_edit_own_orders then raise exception 'Permissões de acesso exigem proprietário ou administrador.' using errcode='42501';end if;
 end if;
 return new;
end $$;
revoke all on function private.guard_manager_catalog_identity() from public,anon,authenticated;
create trigger products_guard_manager_scope before update of org_id,branch_id on public.products for each row execute function private.guard_manager_catalog_identity();
create trigger services_guard_manager_scope before update of org_id,branch_id on public.services for each row execute function private.guard_manager_catalog_identity();
create trigger professionals_guard_manager_identity before insert or update on public.professionals for each row execute function private.guard_manager_catalog_identity();
