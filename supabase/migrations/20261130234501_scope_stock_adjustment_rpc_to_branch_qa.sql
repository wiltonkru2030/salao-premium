-- RPC privilegiada deve repetir o escopo de filial; RLS não protege gravações SECURITY DEFINER.
CREATE OR REPLACE FUNCTION private.adjust_product_stock(p_product_id uuid, p_movement_type text, p_quantity numeric, p_reason text, p_unit_cost numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid()); v_p public.products%rowtype; v_new numeric; v_delta numeric;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_movement_type not in ('in','out','adjustment') then raise exception 'Tipo de ajuste inválido.'; end if;
  if p_quantity is null or p_quantity<0 or (p_movement_type<>'adjustment' and p_quantity=0) then
    raise exception 'Informe uma quantidade válida.'; end if;
  if nullif(btrim(coalesce(p_reason,'')),'') is null then raise exception 'Informe o motivo do ajuste.'; end if;
  select * into v_p from public.products where id=p_product_id for update;
  if not found then raise exception 'Produto não encontrado.'; end if;
  if not private.is_org_admin(v_p.org_id) then raise exception 'Somente administração pode ajustar o estoque.' using errcode='42501'; end if;
  if not private.has_org_role(v_p.org_id,array['owner','admin']) and (v_p.branch_id is null or not private.has_staff_branch_scope(v_p.org_id,v_p.branch_id)) then raise exception 'Estoque fora da unidade autorizada.' using errcode='42501';end if;
  v_new := case p_movement_type when 'in' then v_p.stock_quantity+p_quantity
                                when 'out' then v_p.stock_quantity-p_quantity else p_quantity end;
  if v_new<0 then raise exception 'O estoque não pode ficar negativo.'; end if;
  v_delta := abs(v_new-v_p.stock_quantity);
  if v_delta=0 then raise exception 'A quantidade informada é igual ao estoque atual.'; end if;
  update public.products set stock_quantity=v_new,updated_at=clock_timestamp() where id=v_p.id;
  insert into public.inventory_movements(org_id,branch_id,product_id,movement_type,quantity,unit_cost,reason,created_by)
  values(v_p.org_id,v_p.branch_id,v_p.id,p_movement_type,v_delta,coalesce(p_unit_cost,v_p.cost_price),
         left(btrim(p_reason),240)||case when p_movement_type='adjustment' then ' (de '||v_p.stock_quantity||' para '||v_new||')' else '' end,v_user);
  return jsonb_build_object('product_id',v_p.id,'stock_quantity',v_new);
end $function$;
