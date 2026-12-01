-- Atribuições de unidades da SEG-02. O vínculo organizacional mantém o papel.
-- A tabela permite preparar atribuições antes de ativar o escopo nos módulos.
-- Usa as chaves compostas de branches e org_memberships e auth.uid() nas políticas.

create table public.branch_memberships (
  org_id uuid not null,
  branch_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  primary key (org_id, branch_id, user_id),
  foreign key (org_id, branch_id) references public.branches(org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.org_memberships(org_id, user_id) on delete cascade
);

create index branch_memberships_org_user_idx on public.branch_memberships (org_id, user_id);
create index branch_memberships_created_by_idx on public.branch_memberships (created_by);

alter table public.branch_memberships enable row level security;
revoke all on public.branch_memberships from public, anon, authenticated;
grant select, delete on public.branch_memberships to authenticated;
grant insert (org_id, branch_id, user_id) on public.branch_memberships to authenticated;

create policy branch_memberships_select on public.branch_memberships
for select to authenticated
using (
  private.has_org_role(org_id, array['owner','admin'])
  or (user_id = (select auth.uid()) and private.has_org_role(org_id, array['manager','receptionist']))
);

create policy branch_memberships_insert on public.branch_memberships
for insert to authenticated
with check (private.has_org_role(org_id, array['owner','admin']));

create policy branch_memberships_delete on public.branch_memberships
for delete to authenticated
using (private.has_org_role(org_id, array['owner','admin']));

-- Autoriza o escopo de gestão da unidade. O chamador deve validar a permissão da operação.
-- Para gerente e recepção exige vínculo ativo com a organização e unidade ativa atribuída.
-- Proprietário e administrador conservam o escopo global, inclusive operações centrais.
-- A função privada usa auth.uid() explicitamente para poder compor políticas de branches sem recursão.
create function private.has_staff_branch_scope(target_org uuid, target_branch uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select private.has_org_role(target_org, array['owner','admin'])
     or exists (
       select 1 from public.branch_memberships membership
       join public.branches branch
         on branch.org_id = membership.org_id and branch.id = membership.branch_id
       where membership.org_id = target_org
         and membership.branch_id = target_branch
         and membership.user_id = (select auth.uid())
         and branch.active
         and private.has_org_role(target_org, array['manager','receptionist'])
     );
$function$;

revoke all on function private.has_staff_branch_scope(uuid, uuid) from public, anon, authenticated;
grant execute on function private.has_staff_branch_scope(uuid, uuid) to authenticated;


-- Aplica o escopo de gerente e recepção às consultas e escritas diretas dos módulos.
-- As políticas restritivas compõem a autorização existente. Registros centrais
-- ficam fora do escopo desses papéis enquanto não tiverem uma unidade atribuída.
-- Aplicar após cadastrar os vínculos de unidade e revisar os registros legados.

create policy branches_staff_branch_scope on public.branches
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, id)
);

create policy customers_staff_branch_scope on public.customers
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy appointments_staff_branch_scope on public.appointments
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy appointment_blocks_staff_branch_scope on public.appointment_blocks
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy cash_registers_staff_branch_scope on public.cash_registers
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy cash_movements_staff_branch_scope on public.cash_movements
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy expenses_staff_branch_scope on public.expenses
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

-- As funções de Caixa a seguir também executam em contexto privilegiado.
-- A verificação explícita reutiliza o papel autenticado e a unidade da operação.
CREATE OR REPLACE FUNCTION private.close_cash_register(p_cash_register_id uuid, p_closing_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_register public.cash_registers%rowtype;
  v_expected numeric(14,2);
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_closing_amount is null or p_closing_amount<0 then raise exception 'Valor contado inválido.'; end if;
  select * into v_register from public.cash_registers where id=p_cash_register_id for update;
  if not found then raise exception 'Caixa não encontrado.'; end if;
  if not private.has_org_role(v_register.org_id,array['owner','admin','manager','receptionist','finance'])
    or (private.has_org_role(v_register.org_id,array['manager','receptionist'])
        and not private.has_staff_branch_scope(v_register.org_id,v_register.branch_id)) then
    raise exception 'Sem permissão para fechar o Caixa.';
  end if;
  if v_register.status<>'open' then raise exception 'Este caixa já foi fechado.'; end if;
  select round(v_register.opening_amount+coalesce(sum(case
    when movement_type='income' and payment_method='cash' then amount
    when movement_type='expense' and payment_method='cash' then -amount
    else 0 end),0),2)
  into v_expected from public.cash_movements
  where org_id=v_register.org_id and cash_register_id=v_register.id;
  update public.cash_registers set closing_amount=round(p_closing_amount,2),
    expected_amount=v_expected,status='closed',closed_by=v_user,closed_at=clock_timestamp()
  where id=v_register.id;
  return jsonb_build_object('cash_register_id',v_register.id,'expected_amount',v_expected,
    'closing_amount',round(p_closing_amount,2),'difference',round(p_closing_amount-v_expected,2),'status','closed');
end;
$function$;

CREATE OR REPLACE FUNCTION private.get_cash_register_summary(p_cash_register_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_register public.cash_registers%rowtype;
  v_cash_income numeric(14,2);
  v_cash_expense numeric(14,2);
begin
  if auth.uid() is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_register from public.cash_registers where id=p_cash_register_id for share;
  if not found then raise exception 'Caixa não encontrado.'; end if;
  if not private.has_org_role(v_register.org_id,array['owner','admin','manager','receptionist','finance'])
    or (private.has_org_role(v_register.org_id,array['manager','receptionist'])
        and not private.has_staff_branch_scope(v_register.org_id,v_register.branch_id)) then
    raise exception 'Sem permissão para consultar o resumo do Caixa.';
  end if;
  select
    coalesce(sum(amount) filter(where movement_type='income' and payment_method='cash'),0),
    coalesce(sum(amount) filter(where movement_type='expense' and payment_method='cash'),0)
  into v_cash_income,v_cash_expense
  from public.cash_movements where org_id=v_register.org_id and cash_register_id=v_register.id;
  return jsonb_build_object('cash_register_id',v_register.id,
    'cash_income',v_cash_income,'cash_expense',v_cash_expense,
    'cash_net',v_cash_income-v_cash_expense,
    'expected_cash',v_register.opening_amount+v_cash_income-v_cash_expense);
end;
$function$;

CREATE OR REPLACE FUNCTION private.open_cash_register(p_org_id uuid, p_opening_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid());v_id uuid;
begin
 if v_user is null then raise exception 'Autenticação necessária.'; end if;
 if p_opening_amount is null or p_opening_amount<0 then raise exception 'Valor inicial inválido.'; end if;
 if not private.has_org_role(p_org_id,array['owner','admin','manager','receptionist','finance'])
    or (private.has_org_role(p_org_id,array['manager','receptionist'])
        and not private.has_staff_branch_scope(p_org_id,null)) then raise exception 'Sem permissão para abrir o Caixa.'; end if;
 perform 1 from public.organizations where id=p_org_id for update;
 if exists(select 1 from public.cash_registers where org_id=p_org_id and branch_id is null and status='open') then raise exception 'Já existe um caixa aberto para esta unidade.'; end if;
 insert into public.cash_registers(org_id,branch_id,opening_amount,status,opened_by) values(p_org_id,null,p_opening_amount,'open',v_user) returning id into v_id;
 return jsonb_build_object('cash_register_id',v_id,'opening_amount',p_opening_amount,'status','open');
end;
$function$;

CREATE OR REPLACE FUNCTION private.open_cash_register_for_branch(p_org_id uuid, p_branch_id uuid, p_opening_amount numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_register_id uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_opening_amount is null or p_opening_amount < 0 then raise exception 'Valor inicial inválido.'; end if;
  if not private.has_org_role(p_org_id,array['owner','admin','manager','receptionist','finance'])
    or (private.has_org_role(p_org_id,array['manager','receptionist'])
        and not private.has_staff_branch_scope(p_org_id,p_branch_id)) then
    raise exception 'Sem permissão para abrir o Caixa.';
  end if;
  if p_branch_id is null then
    return private.open_cash_register(p_org_id,p_opening_amount);
  end if;
  perform 1 from public.branches
   where org_id=p_org_id and id=p_branch_id and active=true
   for update;
  if not found then raise exception 'Unidade não encontrada ou inativa.'; end if;
  if exists(select 1 from public.cash_registers
     where org_id=p_org_id and branch_id=p_branch_id and status='open') then
    raise exception 'Já existe um caixa aberto para esta unidade.';
  end if;
  insert into public.cash_registers(org_id,branch_id,opening_amount,status,opened_by)
  values(p_org_id,p_branch_id,round(p_opening_amount,2),'open',v_user)
  returning id into v_register_id;
  return jsonb_build_object('cash_register_id',v_register_id,'branch_id',p_branch_id,
    'opening_amount',round(p_opening_amount,2),'status','open');
end;
$function$;

CREATE OR REPLACE FUNCTION private.register_cash_movement(p_org_id uuid, p_movement_type text, p_amount numeric, p_payment_method text, p_category text, p_description text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid()); v_register uuid; v_id uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_movement_type not in ('income','expense') then raise exception 'Tipo de movimentação inválido.'; end if;
  if p_amount is null or p_amount<=0 then raise exception 'Informe um valor maior que zero.'; end if;
  if p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
    raise exception 'Forma de pagamento inválida.'; end if;
  if p_category not in ('manual_income','supply','withdrawal','manual_expense','adjustment') then
    raise exception 'Categoria de movimentação inválida.'; end if;
  if nullif(btrim(coalesce(p_description,'')),'') is null then raise exception 'Descreva a movimentação.'; end if;
  if p_movement_type='expense' and not private.has_org_role(p_org_id,array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode registrar saídas manuais.'; end if;
  if not private.has_org_role(p_org_id,array['owner','admin','manager','receptionist','finance'])
    or (private.has_org_role(p_org_id,array['manager','receptionist'])
        and not private.has_staff_branch_scope(p_org_id,null)) then
    raise exception 'Sem permissão para movimentar o Caixa.'; end if;
  select id into v_register from public.cash_registers
   where org_id=p_org_id and branch_id is null and status='open' order by opened_at desc limit 1 for update;
  if v_register is null then raise exception 'Abra o Caixa antes de registrar movimentações.'; end if;
  insert into public.cash_movements(org_id,cash_register_id,movement_type,category,description,amount,payment_method,created_by)
  values(p_org_id,v_register,p_movement_type,p_category,left(btrim(p_description),240),round(p_amount,2),p_payment_method,v_user)
  returning id into v_id;
  return jsonb_build_object('cash_movement_id',v_id,'cash_register_id',v_register);
end $function$;


-- Estende o escopo da SEG-02 para recebimentos, devoluções, cancelamentos e despesas.
-- As RPCs privilegiadas verificam a unidade da comanda ou despesa sob bloqueio,
-- e gerente e recepção não podem lançar movimentos no Caixa central.

create policy service_orders_staff_branch_scope on public.service_orders
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy service_order_payments_staff_branch_scope on public.service_order_payments
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy sales_staff_branch_scope on public.sales
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy inventory_movements_staff_branch_scope on public.inventory_movements
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy service_order_items_staff_branch_scope on public.service_order_items
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or exists (
    select 1 from public.service_orders parent
    where parent.org_id = service_order_items.org_id and parent.id = service_order_items.order_id
      and private.has_staff_branch_scope(parent.org_id, parent.branch_id)
  )
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or exists (
    select 1 from public.service_orders parent
    where parent.org_id = service_order_items.org_id and parent.id = service_order_items.order_id
      and private.has_staff_branch_scope(parent.org_id, parent.branch_id)
  )
);

create policy sale_items_staff_branch_scope on public.sale_items
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or exists (
    select 1 from public.sales parent
    where parent.org_id = sale_items.org_id and parent.id = sale_items.sale_id
      and private.has_staff_branch_scope(parent.org_id, parent.branch_id)
  )
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or exists (
    select 1 from public.sales parent
    where parent.org_id = sale_items.org_id and parent.id = sale_items.sale_id
      and private.has_staff_branch_scope(parent.org_id, parent.branch_id)
  )
);

CREATE OR REPLACE FUNCTION private.register_service_order_payment(p_order_id uuid, p_amount numeric, p_payment_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.service_orders%rowtype;
  v_payment_id uuid;
  v_cash_id uuid;
  v_cash_movement_id uuid;
  v_sale_id uuid;
  v_paid numeric;
  v_rate numeric;
  v_default_product_rate numeric;
  v_product_commission_enabled boolean := false;
  v_item record;
  v_product public.products%rowtype;
  v_user uuid := (select auth.uid());
  v_closed boolean := false;
  v_items_subtotal numeric := 0;
  v_item_base_total numeric := 0;
  v_item_base numeric := 0;
  v_prior_base numeric := 0;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<=0 or p_amount<>round(p_amount,2) then raise exception 'Informe um valor positivo com até duas casas decimais.' using errcode='22023'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
    raise exception 'Forma de pagamento inválida.';
  end if;

  select * into v_order from public.service_orders where id = p_order_id for update;
  if not found then raise exception 'Comanda não encontrada.'; end if;

  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not coalesce((
    private.has_org_role(v_order.org_id,array['owner','admin','manager','receptionist'])
    or private.professional_app_scope(v_order.org_id) = 'all'
  ),false) then raise exception 'Sem permissão para receber pagamento.' using errcode='42501'; end if;
  if v_order.status in ('cancelled','closed') then raise exception 'Esta comanda não aceita pagamentos.'; end if;
  if v_order.total <= 0 then raise exception 'Adicione serviços ou produtos antes de receber.'; end if;

  select coalesce(sum(amount),0) into v_paid
    from public.service_order_payments
   where org_id = v_order.org_id and order_id = v_order.id and status = 'confirmed';
  if p_amount > v_order.total - v_paid then
    raise exception 'O pagamento ultrapassa o saldo da comanda.';
  end if;

  select id into v_cash_id
    from public.cash_registers
   where org_id = v_order.org_id
     and status = 'open'
     and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist'])))
   order by (branch_id is not null) desc,opened_at desc
   limit 1 for update;
  if v_cash_id is null then raise exception 'Abra o Caixa antes de receber pagamentos.'; end if;

  insert into public.service_order_payments(
    org_id,order_id,branch_id,cash_register_id,amount,payment_method,status,paid_at,created_by
  ) values (
    v_order.org_id,v_order.id,v_order.branch_id,v_cash_id,p_amount,p_payment_method,'confirmed',now(),v_user
  ) returning id into v_payment_id;

  -- Cada recebimento gera sua própria entrada no Caixa, inclusive pagamentos parciais.
  insert into public.cash_movements(
    org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by
  ) values (
    v_order.org_id,v_order.branch_id,v_cash_id,v_order.id,'income','service_order',
    'Recebimento da comanda #' || v_order.order_number,p_amount,p_payment_method,v_user
  ) returning id into v_cash_movement_id;

  update public.service_order_payments set cash_movement_id = v_cash_movement_id where id = v_payment_id;
  v_paid := v_paid + p_amount;

  if v_paid = v_order.total then
    insert into public.sales(
      org_id,branch_id,customer_id,appointment_id,status,subtotal,discount,total,payment_method,notes,sold_at,created_by
    ) values (
      v_order.org_id,v_order.branch_id,v_order.customer_id,v_order.appointment_id,
      'paid',v_order.subtotal,v_order.discount,v_order.total,'multiple',
      'Fechamento da comanda #' || v_order.order_number,now(),v_user
    ) returning id into v_sale_id;

    select coalesce(sum(total),0) into v_items_subtotal
      from public.service_order_items where org_id=v_order.org_id and order_id=v_order.id;
    for v_item in
      select * from public.service_order_items
       where org_id = v_order.org_id and order_id = v_order.id
       order by created_at,id
    loop
      v_item_base_total := case when v_items_subtotal>0
        then round(greatest(v_item.total,0)*v_order.total/v_items_subtotal,2) else 0 end;
      select coalesce(sum(c.base_amount),0) into v_prior_base
        from public.commissions c
       where c.org_id=v_order.org_id and c.service_order_item_id=v_item.id
         and c.service_order_payment_id is not null;
      v_item_base := greatest(v_item_base_total-v_prior_base,0);
      insert into public.sale_items(
        org_id,sale_id,product_id,service_id,description,quantity,unit_price,discount,total
      ) values (
        v_order.org_id,v_sale_id,v_item.product_id,v_item.service_id,v_item.description,
        v_item.quantity,v_item.unit_price,v_item.discount,v_item.total
      );

      if v_item.item_type = 'product' and v_item.product_id is not null then
        select * into v_product from public.products
         where org_id = v_order.org_id and id = v_item.product_id for update;
        if not found or v_product.stock_quantity < v_item.quantity then
          raise exception 'Estoque insuficiente para o produto %.',v_item.description;
        end if;
        update public.products
           set stock_quantity = stock_quantity - v_item.quantity, updated_at = now()
         where org_id = v_order.org_id and id = v_item.product_id;
        insert into public.inventory_movements(
          org_id,branch_id,product_id,movement_type,quantity,unit_cost,reason,reference_id,created_by
        ) values (
          v_order.org_id,v_order.branch_id,v_item.product_id,'out',v_item.quantity,v_product.cost_price,
          'Venda pela comanda #' || v_order.order_number,v_order.id,v_user
        );

        if v_item.professional_id is not null then
          v_product_commission_enabled := false;
          v_default_product_rate := null;
          select coalesce((setting_value->>'enabled')::boolean,false),
                 nullif(setting_value->>'default_rate','')::numeric
            into v_product_commission_enabled,v_default_product_rate
            from public.app_settings
           where org_id = v_order.org_id
             and setting_key = 'product_commission'
             and (branch_id is null or branch_id is not distinct from v_order.branch_id)
           order by (branch_id is not null) desc
           limit 1;

          if coalesce(v_product_commission_enabled,false) then
            v_rate := null;
            select cr.rate into v_rate
              from public.commission_rules cr
             where cr.org_id = v_order.org_id
               and cr.active = true
               and cr.item_type = 'product'
               and cr.service_id is null
               and (cr.professional_id = v_item.professional_id or cr.professional_id is null)
               and (cr.product_id = v_item.product_id or cr.product_id is null)
             order by (cr.professional_id is not null) desc,
                      (cr.product_id is not null) desc
             limit 1;
            if v_rate is null then
              select coalesce(v_default_product_rate,commission_rate) into v_rate
                from public.professionals
               where org_id = v_order.org_id and id = v_item.professional_id;
            end if;

            insert into public.commissions(
              org_id,professional_id,sale_id,appointment_id,service_order_item_id,service_order_payment_id,
              item_type,base_amount,rate,amount,status
            ) values (
              v_order.org_id,v_item.professional_id,v_sale_id,v_order.appointment_id,v_item.id,v_payment_id,
              'product',v_item_base,coalesce(v_rate,0),
              round(v_item_base*coalesce(v_rate,0)/100,2),'pending'
            ) on conflict (org_id,service_order_item_id,service_order_payment_id)
              where service_order_item_id is not null and service_order_payment_id is not null do nothing;
          end if;
        end if;

      elsif v_item.item_type = 'service' and v_item.professional_id is not null then
        v_rate := null;
        select cr.rate into v_rate
          from public.commission_rules cr
         where cr.org_id = v_order.org_id
           and cr.active = true
           and cr.item_type = 'service'
           and cr.product_id is null
           and (cr.professional_id = v_item.professional_id or cr.professional_id is null)
           and (cr.service_id = v_item.service_id or cr.service_id is null)
         order by (cr.professional_id is not null) desc,
                  (cr.service_id is not null) desc
         limit 1;
        if v_rate is null then
          select commission_rate into v_rate
            from public.professionals
           where org_id = v_order.org_id and id = v_item.professional_id;
        end if;

        insert into public.commissions(
          org_id,professional_id,sale_id,appointment_id,service_order_item_id,service_order_payment_id,
          item_type,base_amount,rate,amount,status
        ) values (
          v_order.org_id,v_item.professional_id,v_sale_id,coalesce(v_item.source_appointment_id,v_order.appointment_id),v_item.id,v_payment_id,
          'service',v_item_base,coalesce(v_rate,0),
          round(v_item_base*coalesce(v_rate,0)/100,2),'pending'
        ) on conflict (org_id,service_order_item_id,service_order_payment_id)
          where service_order_item_id is not null and service_order_payment_id is not null do nothing;
      end if;
    end loop;

    update public.commissions c set sale_id=v_sale_id
     where c.org_id=v_order.org_id
       and c.service_order_item_id in (
         select i.id from public.service_order_items i
          where i.org_id=v_order.org_id and i.order_id=v_order.id
       );
    update public.cash_movements cm
       set sale_id = v_sale_id
     where cm.org_id = v_order.org_id
       and cm.id in (
         select p.cash_movement_id from public.service_order_payments p
          where p.org_id = v_order.org_id and p.order_id = v_order.id and p.cash_movement_id is not null
       );

    update public.service_orders
       set status = 'closed',sale_id = v_sale_id,closed_at = now(),updated_at = now()
     where org_id = v_order.org_id and id = v_order.id;
    update public.appointments
       set status = 'completed',completed_at = coalesce(completed_at,now()),updated_at = now()
     where org_id = v_order.org_id
       and service_order_id = v_order.id
       and status not in ('cancelled','completed');
    v_closed := true;
  else
    perform private.accrue_partial_service_order_commissions(v_order.id,v_payment_id,p_amount);
    update public.service_orders
       set status = 'partially_paid',updated_at = now()
     where org_id = v_order.org_id and id = v_order.id;
  end if;

  return jsonb_build_object(
    'payment_id',v_payment_id,'cash_movement_id',v_cash_movement_id,'sale_id',v_sale_id,
    'paid_total',v_paid,'balance',greatest(v_order.total-v_paid,0),'closed',v_closed
  );
end;
$function$;

CREATE OR REPLACE FUNCTION private.cancel_service_order(p_order_id uuid, p_refund_payments boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid());v_order public.service_orders%rowtype;v_payment record;v_register_id uuid;v_refund_total numeric:=0;v_refund_count integer:=0;v_movement uuid;
begin
 if v_user is null then raise exception 'Autenticação necessária.'; end if;
 select * into v_order from public.service_orders where id=p_order_id for update;
 if not found then raise exception 'Comanda não encontrada.'; end if;
  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
 if not private.has_org_role(v_order.org_id,array['owner','admin','manager','receptionist']) then raise exception 'Sem permissão para cancelar esta comanda.'; end if;
 if v_order.status in ('closed','cancelled') then raise exception 'Esta comanda não pode ser cancelada por este fluxo.'; end if;
 if exists(select 1 from public.commissions c join public.service_order_items i on i.id=c.service_order_item_id where i.org_id=v_order.org_id and i.order_id=v_order.id and c.status='paid') then
  raise exception 'Há comissões já pagas. Faça o ajuste financeiro das comissões antes de cancelar.';
 end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=v_order.org_id and p.order_id=v_order.id and p.status='confirmed') then
  if not p_refund_payments then raise exception 'Esta comanda tem recebimentos. Confirme o estorno integral para cancelar.'; end if;
  if not private.has_org_role(v_order.org_id,array['owner','admin','manager','finance']) then raise exception 'Somente administração ou financeiro pode estornar pagamentos.'; end if;
  select id into v_register_id from public.cash_registers where org_id=v_order.org_id and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist']))) and status='open' order by (branch_id is not null) desc,opened_at desc limit 1 for update;
  if v_register_id is null then raise exception 'Abra o Caixa da unidade para registrar os estornos.'; end if;
  for v_payment in select * from public.service_order_payments where org_id=v_order.org_id and order_id=v_order.id and status='confirmed' order by paid_at,id for update loop
   insert into public.cash_movements(org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by)
   values(v_order.org_id,v_order.branch_id,v_register_id,v_order.id,'expense','service_order_refund','Estorno do pagamento da Comanda #'||v_order.order_number,v_payment.amount,v_payment.payment_method,v_user)
   returning id into v_movement;
   update public.service_order_payments set status='refunded',refund_cash_movement_id=v_movement,refunded_at=clock_timestamp(),refunded_by=v_user where id=v_payment.id;
   v_refund_total:=v_refund_total+v_payment.amount;v_refund_count:=v_refund_count+1;
  end loop;
  update public.commissions c set status='cancelled'
   where c.org_id=v_order.org_id and c.status in ('pending','approved')
     and c.service_order_payment_id in (select p.id from public.service_order_payments p where p.org_id=v_order.org_id and p.order_id=v_order.id and p.status='refunded');
 end if;
 update public.service_orders set status='cancelled',updated_at=clock_timestamp() where org_id=v_order.org_id and id=v_order.id;
 update public.appointments set status='cancelled',cancelled_at=coalesce(cancelled_at,clock_timestamp())
  where org_id=v_order.org_id and service_order_id=v_order.id and status not in ('cancelled','completed','no_show');
 update public.appointment_groups g set status='cancelled',updated_at=clock_timestamp()
  where g.org_id=v_order.org_id and exists(select 1 from public.appointments a where a.org_id=v_order.org_id and a.appointment_group_id=g.id and a.service_order_id=v_order.id)
    and not exists(select 1 from public.appointments a where a.org_id=v_order.org_id and a.appointment_group_id=g.id and a.status not in ('cancelled','completed','no_show'));
 return jsonb_build_object('order_id',v_order.id,'status','cancelled','refunded_amount',v_refund_total,'refunded_payments',v_refund_count);
end;
$function$;

CREATE OR REPLACE FUNCTION private.refund_service_order(p_order_id uuid, p_return_stock boolean DEFAULT true, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid()); v_order public.service_orders%rowtype; v_register uuid; v_payment record;
        v_item record; v_move uuid; v_total numeric:=0; v_count int:=0; v_returned int:=0;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_order from public.service_orders where id=p_order_id for update;
  if not found then raise exception 'Comanda não encontrada.'; end if;
  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not private.has_org_role(v_order.org_id,array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode devolver uma comanda paga.'; end if;
  if v_order.status<>'closed' then raise exception 'A devolução se aplica somente a comandas quitadas. Para as demais, use o cancelamento.'; end if;
  if exists(select 1 from public.commissions c join public.service_order_items i on i.id=c.service_order_item_id
             where i.org_id=v_order.org_id and i.order_id=v_order.id and c.status='paid') then
    raise exception 'Há comissões já pagas desta comanda. Faça o ajuste com o profissional antes da devolução.'; end if;
  select id into v_register from public.cash_registers
   where org_id=v_order.org_id and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist']))) and status='open'
   order by (branch_id is not null) desc,opened_at desc limit 1 for update;
  if v_register is null then raise exception 'Abra o Caixa para registrar a devolução.'; end if;
  for v_payment in select * from public.service_order_payments
                    where org_id=v_order.org_id and order_id=v_order.id and status='confirmed' order by paid_at,id for update loop
    insert into public.cash_movements(org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by)
    values(v_order.org_id,v_order.branch_id,v_register,v_order.id,'expense','service_order_refund',
           'Devolução da Comanda #'||v_order.order_number||coalesce(' · '||nullif(btrim(p_reason),''),''),v_payment.amount,v_payment.payment_method,v_user)
    returning id into v_move;
    update public.service_order_payments set status='refunded',refund_cash_movement_id=v_move,refunded_at=clock_timestamp(),refunded_by=v_user
     where id=v_payment.id;
    v_total:=v_total+v_payment.amount; v_count:=v_count+1;
  end loop;
  update public.commissions c set status='cancelled'
   where c.org_id=v_order.org_id and c.status in ('pending','approved')
     and c.service_order_item_id in (select i.id from public.service_order_items i where i.org_id=v_order.org_id and i.order_id=v_order.id);
  if v_order.sale_id is not null then
    update public.sales set status='refunded' where org_id=v_order.org_id and id=v_order.sale_id;
  end if;
  if coalesce(p_return_stock,true) then
    for v_item in select * from public.service_order_items
                   where org_id=v_order.org_id and order_id=v_order.id and item_type='product' and product_id is not null loop
      update public.products set stock_quantity=stock_quantity+v_item.quantity,updated_at=clock_timestamp()
       where org_id=v_order.org_id and id=v_item.product_id;
      insert into public.inventory_movements(org_id,branch_id,product_id,movement_type,quantity,reason,reference_id,created_by)
      values(v_order.org_id,v_order.branch_id,v_item.product_id,'in',v_item.quantity,'Devolução da comanda #'||v_order.order_number,v_order.id,v_user);
      v_returned:=v_returned+1;
    end loop;
  end if;
  update public.service_orders set status='cancelled',updated_at=clock_timestamp() where id=v_order.id;
  return jsonb_build_object('order_id',v_order.id,'status','cancelled','refunded_amount',v_total,'refunded_payments',v_count,'returned_products',v_returned);
end $function$;

CREATE OR REPLACE FUNCTION private.pay_expense(p_expense_id uuid, p_payment_method text, p_use_cash boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_exp public.expenses%rowtype;
  v_register uuid;
  v_move uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
    raise exception 'Forma de pagamento inválida.';
  end if;
  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then raise exception 'Despesa não encontrada.'; end if;
  if private.has_org_role(v_exp.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_exp.org_id, v_exp.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not private.has_org_role(v_exp.org_id,array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode pagar despesas.';
  end if;
  if v_exp.status <> 'pending' then raise exception 'Esta despesa já foi paga ou cancelada.'; end if;
  if v_exp.amount is null or v_exp.amount <= 0 then
    raise exception 'O valor da despesa precisa ser maior que zero.';
  end if;
  if coalesce(p_use_cash,true) then
    select cr.id into v_register
      from public.cash_registers cr
     where cr.org_id = v_exp.org_id and cr.status = 'open'
       and (cr.branch_id is not distinct from v_exp.branch_id or (cr.branch_id is null and not private.has_org_role(v_exp.org_id, array['manager','receptionist'])))
     order by (cr.branch_id is not null) desc, cr.opened_at desc
     limit 1 for update;
    if v_register is null then
      raise exception 'Abra o Caixa da unidade ou o Caixa central antes de pagar a despesa.';
    end if;
    insert into public.cash_movements(
      org_id,branch_id,cash_register_id,movement_type,category,description,amount,payment_method,created_by
    ) values(
      v_exp.org_id,v_exp.branch_id,v_register,'expense','expense',
      'Despesa: ' || left(v_exp.description,200),round(v_exp.amount,2),p_payment_method,v_user
    ) returning id into v_move;
  end if;
  update public.expenses set status='paid',paid_at=clock_timestamp()
   where id=v_exp.id and status='pending';
  if not found then
    raise exception 'A despesa foi alterada por outra operação. Atualize e tente novamente.';
  end if;
  return jsonb_build_object(
    'expense_id',v_exp.id,'cash_movement_id',v_move,
    'cash_register_id',v_register,'status','paid'
  );
end;
$function$;


-- Aplica o escopo de unidade a espera, encaixes e início de atendimento.
-- Preserva a autorização atual de cada operação e acrescenta o vínculo de unidade.

create policy appointment_waitlist_staff_branch_scope on public.appointment_waitlist
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy appointment_groups_staff_branch_scope on public.appointment_groups
as restrictive for all to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
)
with check (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

CREATE OR REPLACE FUNCTION private.list_appointment_waitlist(p_org_id uuid, p_branch_id uuid, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50)
 RETURNS TABLE(waitlist_id uuid, customer_id uuid, customer_name text, customer_phone text, service_id uuid, service_name text, professional_id uuid, professional_name text, preferred_from date, preferred_until date, time_from time without time zone, time_until time without time zone, status text, notes text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager','receptionist']),false)
 then raise exception 'Sem permissão para consultar a lista de espera.' using errcode='42501'; end if;
 if private.has_org_role(p_org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(p_org_id, p_branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100
 then raise exception 'Paginação da lista de espera inválida.' using errcode='22023'; end if;
 return query
 select w.id,w.customer_id,c.name,c.phone,w.service_id,s.name,w.professional_id,p.name,
  w.preferred_from,w.preferred_until,w.time_from,w.time_until,w.status,w.notes,w.created_at
 from public.appointment_waitlist w
 join public.customers c on c.org_id=w.org_id and c.id=w.customer_id
  and (not private.has_org_role(c.org_id, array['manager','receptionist'])
      or private.has_staff_branch_scope(c.org_id, c.branch_id))
 join public.services s on s.org_id=w.org_id and s.id=w.service_id
 left join public.professionals p on p.org_id=w.org_id and p.id=w.professional_id
 where w.org_id=p_org_id and w.branch_id=p_branch_id
 order by w.created_at desc,w.id desc
 limit p_limit offset p_offset;
end;
$function$;

CREATE OR REPLACE FUNCTION private.find_appointment_waitlist_openings(p_org_id uuid, p_branch_id uuid, p_date date, p_limit integer DEFAULT 20)
 RETURNS TABLE(waitlist_id uuid, customer_id uuid, customer_name text, service_id uuid, service_name text, professional_id uuid, professional_name text, starts_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_tz text;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager','receptionist']),false)
 then raise exception 'Sem permissão para consultar encaixes.' using errcode='42501'; end if;
 if private.has_org_role(p_org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(p_org_id, p_branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if p_date is null or p_limit is null or p_limit not between 1 and 50
 then raise exception 'Selecione uma data e limite válidos.' using errcode='22023'; end if;
 select o.timezone into v_tz from public.organizations o where o.id=p_org_id;
 if v_tz is null or p_date<(now() at time zone v_tz)::date
 then raise exception 'Selecione uma data futura no fuso do salão.' using errcode='22023'; end if;
 -- A disponibilidade online só pode ser utilizada quando a unidade está publicada.
 if not exists(
  select 1 from public.salon_public_profiles sp
  join public.branch_public_profiles bp on bp.org_id=sp.org_id
  join public.branches b on b.org_id=bp.org_id and b.id=bp.branch_id and b.active
  where sp.org_id=p_org_id and sp.is_published and bp.branch_id=p_branch_id and bp.is_published
 ) then return; end if;
 return query
 with waiting as (
   select w.* from public.appointment_waitlist w
   where w.org_id=p_org_id and w.branch_id=p_branch_id and w.status in ('waiting','contacted')
     and p_date between w.preferred_from and w.preferred_until
   order by w.created_at,w.id limit 40
 )
 select w.id,w.customer_id,c.name,w.service_id,svc.name,s.professional_id,s.professional_name,s.starts_at
 from waiting w
 join public.customers c on c.org_id=w.org_id and c.id=w.customer_id and c.active
  and (not private.has_org_role(c.org_id, array['manager','receptionist'])
      or private.has_staff_branch_scope(c.org_id, c.branch_id))
 join public.services svc on svc.org_id=w.org_id and svc.id=w.service_id and svc.active
 cross join lateral private.get_customer_available_slots(
  w.org_id,w.branch_id,w.service_id,p_date,w.professional_id,15) s
 where (s.starts_at at time zone v_tz)::time>=w.time_from
   and ((s.starts_at at time zone v_tz)+make_interval(mins=>svc.duration_minutes))::date=p_date
   and ((s.starts_at at time zone v_tz)+make_interval(mins=>svc.duration_minutes))::time<=w.time_until
 order by w.created_at,s.starts_at,w.id limit p_limit;
end;
$function$;

CREATE OR REPLACE FUNCTION private.add_appointment_waitlist(p_org_id uuid, p_branch_id uuid, p_customer_id uuid, p_service_id uuid, p_professional_id uuid, p_preferred_from date, p_preferred_until date, p_time_from time without time zone, p_time_until time without time zone, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;v_timezone text;v_today date;v_duration integer;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager','receptionist']),false)
 then raise exception 'Sem permissão para registrar a lista de espera.' using errcode='42501'; end if;
 if private.has_org_role(p_org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(p_org_id, p_branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 select o.timezone into v_timezone from public.organizations o where o.id=p_org_id;
 if not found then raise exception 'Organização inválida.' using errcode='22023'; end if;
 v_today:=(now() at time zone v_timezone)::date;
 if p_preferred_from is null or p_preferred_until is null or p_preferred_from<v_today
   or p_preferred_from>v_today+90 or p_preferred_until>v_today+90
   or p_preferred_until<p_preferred_from or p_time_from is null or p_time_until is null
   or p_time_until<=p_time_from
 then raise exception 'Informe datas e horários futuros válidos, dentro de 90 dias.' using errcode='22023'; end if;
 if char_length(coalesce(p_notes,''))>500 then raise exception 'As observações devem ter até 500 caracteres.' using errcode='22023'; end if;
 if not exists(select 1 from public.branches b where b.org_id=p_org_id and b.id=p_branch_id and b.active)
 then raise exception 'A unidade informada está indisponível.' using errcode='22023'; end if;
 if not exists(select 1 from public.customers c where c.org_id=p_org_id and c.id=p_customer_id and c.active
  and (not private.has_org_role(c.org_id, array['manager','receptionist'])
      or private.has_staff_branch_scope(c.org_id, c.branch_id)))
 then raise exception 'Cliente não encontrado ou inativo.' using errcode='22023'; end if;
 select s.duration_minutes into v_duration from public.services s where s.org_id=p_org_id
  and s.id=p_service_id and s.active and (s.branch_id is null or s.branch_id=p_branch_id);
 if not found then raise exception 'Serviço indisponível nesta unidade.' using errcode='22023'; end if;
 if (extract(epoch from (p_time_until-p_time_from)))/60<v_duration
 then raise exception 'A janela informada é menor que a duração do serviço.' using errcode='22023'; end if;
 if p_professional_id is not null and not exists(
   select 1 from public.professionals p
   join public.professional_services ps on ps.org_id=p.org_id and ps.professional_id=p.id
   where p.org_id=p_org_id and p.id=p_professional_id and p.active
    and (p.branch_id is null or p.branch_id=p_branch_id) and ps.service_id=p_service_id
 ) then raise exception 'Profissional não habilitado para esse serviço.' using errcode='22023'; end if;
 insert into public.appointment_waitlist(org_id,branch_id,customer_id,service_id,professional_id,
  preferred_from,preferred_until,time_from,time_until,notes)
 values(p_org_id,p_branch_id,p_customer_id,p_service_id,p_professional_id,
  p_preferred_from,p_preferred_until,p_time_from,p_time_until,nullif(btrim(p_notes),''))
 returning id into v_id;
 return v_id;
exception when unique_violation then
 raise exception 'Já existe uma solicitação ativa para esta cliente, serviço e profissional.' using errcode='23505';
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_appointment_waitlist_status(p_org_id uuid, p_waitlist_id uuid, p_status text, p_appointment_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row public.appointment_waitlist%rowtype;v_tz text;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager','receptionist']),false)
 then raise exception 'Sem permissão para alterar a lista de espera.' using errcode='42501'; end if;
 select * into v_row from public.appointment_waitlist
  where org_id=p_org_id and id=p_waitlist_id for update;
 if not found then raise exception 'Solicitação de espera não encontrada.' using errcode='22023'; end if;
 if private.has_org_role(p_org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(p_org_id, v_row.branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if v_row.status=p_status and v_row.matched_appointment_id is not distinct from p_appointment_id then return v_row.id; end if;
 if v_row.status in ('cancelled','booked') or p_status not in ('contacted','booked','cancelled')
 then raise exception 'Esta solicitação não admite a alteração solicitada.' using errcode='22023'; end if;
 if p_status='booked' then
   if p_appointment_id is null then raise exception 'Vincule o agendamento confirmado antes de concluir a espera.' using errcode='22023'; end if;
   select o.timezone into v_tz from public.organizations o where o.id=p_org_id;
   if not exists(
    select 1 from public.appointments a
    where a.id=p_appointment_id and a.org_id=p_org_id and a.branch_id=v_row.branch_id
      and a.customer_id=v_row.customer_id and a.service_id=v_row.service_id
      and (v_row.professional_id is null or a.professional_id=v_row.professional_id)
      and a.status in ('scheduled','confirmed','arrived','in_progress','completed')
      and (a.starts_at at time zone v_tz)::date between v_row.preferred_from and v_row.preferred_until
      and (a.starts_at at time zone v_tz)::time>=v_row.time_from
      and (a.ends_at at time zone v_tz)::time<=v_row.time_until
   ) then raise exception 'O agendamento não corresponde à solicitação de espera.' using errcode='22023'; end if;
 elsif p_appointment_id is not null then
   raise exception 'Somente solicitações agendadas podem ter um atendimento vinculado.' using errcode='22023';
 end if;
 update public.appointment_waitlist set status=p_status,matched_appointment_id=p_appointment_id,updated_at=now()
 where org_id=p_org_id and id=v_row.id;
 return v_row.id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.book_appointment_from_waitlist(p_org_id uuid, p_waitlist_id uuid, p_professional_id uuid, p_starts_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_wait public.appointment_waitlist%rowtype;
 v_customer public.customers%rowtype;
 v_service public.services%rowtype;
 v_professional public.professionals%rowtype;
 v_timezone text;
 v_date date;
 v_end timestamptz;
 v_appointment_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager','receptionist']),false)
 then raise exception 'Sem permissão para criar encaixes.' using errcode='42501'; end if;
 if p_starts_at is null or not isfinite(p_starts_at) or p_starts_at<=clock_timestamp() or p_professional_id is null
 then raise exception 'Selecione um horário futuro válido.' using errcode='22023'; end if;
 select * into v_wait from public.appointment_waitlist
 where org_id=p_org_id and id=p_waitlist_id for update;
 if not found then raise exception 'Solicitação de espera não encontrada.' using errcode='22023'; end if;
 if private.has_org_role(p_org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(p_org_id, v_wait.branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if v_wait.status='booked' and v_wait.matched_appointment_id is not null then
   select a.id into v_appointment_id from public.appointments a
   where a.id=v_wait.matched_appointment_id and a.org_id=p_org_id and a.professional_id=p_professional_id
     and a.starts_at=p_starts_at and a.status not in ('cancelled','no_show');
   if found then return v_appointment_id; end if;
   raise exception 'Esta solicitação já foi agendada. Consulte a Agenda.' using errcode='23505';
 end if;
 if v_wait.status not in ('waiting','contacted') then
   raise exception 'Esta solicitação não está mais aguardando encaixe.' using errcode='22023'; end if;
 if v_wait.professional_id is not null and v_wait.professional_id<>p_professional_id
 then raise exception 'A profissional selecionada é diferente da preferência da cliente.' using errcode='22023'; end if;
 select timezone into v_timezone from public.organizations where id=p_org_id;
 if not found then raise exception 'Organização inválida.' using errcode='22023'; end if;
 v_date:=(p_starts_at at time zone v_timezone)::date;
 if v_date not between v_wait.preferred_from and v_wait.preferred_until
 then raise exception 'O horário está fora das datas solicitadas.' using errcode='22023'; end if;
 select * into v_service from public.services s
 where s.org_id=p_org_id and s.id=v_wait.service_id and s.active
   and (s.branch_id is null or s.branch_id=v_wait.branch_id);
 if not found then raise exception 'O serviço não está disponível nesta unidade.' using errcode='22023'; end if;
 v_end:=p_starts_at+make_interval(mins=>v_service.duration_minutes);
 if (p_starts_at at time zone v_timezone)::time<v_wait.time_from
   or (v_end at time zone v_timezone)::date<>v_date
   or (v_end at time zone v_timezone)::time>v_wait.time_until
 then raise exception 'O horário está fora da janela solicitada.' using errcode='22023'; end if;
 select * into v_customer from public.customers c
 where c.org_id=p_org_id and c.id=v_wait.customer_id and c.active
   and (not private.has_org_role(c.org_id, array['manager','receptionist'])
      or private.has_staff_branch_scope(c.org_id, c.branch_id));
 if not found then raise exception 'A cliente não está ativa.' using errcode='22023'; end if;
 select * into v_professional from public.professionals p
 where p.org_id=p_org_id and p.id=p_professional_id and p.active
   and (p.branch_id is null or p.branch_id=v_wait.branch_id)
   and exists(select 1 from public.professional_services ps
     where ps.org_id=p_org_id and ps.professional_id=p.id and ps.service_id=v_wait.service_id);
 if not found then raise exception 'Profissional indisponível para este serviço.' using errcode='22023'; end if;
 if not exists(
  select 1 from private.get_customer_available_slots(
    p_org_id,v_wait.branch_id,v_wait.service_id,v_date,p_professional_id,15) slot
  where slot.starts_at=p_starts_at and slot.professional_id=p_professional_id
 ) then raise exception 'O horário deixou de estar disponível. Consulte novamente.' using errcode='23P01'; end if;

 insert into public.appointments(
  org_id,branch_id,customer_id,professional_id,service_id,
  customer_name,customer_phone,service_name,professional_name,starts_at,ends_at,
  price,status,booking_source,created_by,comanda_strategy,notes)
 values(
  p_org_id,v_wait.branch_id,v_wait.customer_id,p_professional_id,v_wait.service_id,
  v_customer.name,v_customer.phone,v_service.name,v_professional.name,p_starts_at,v_end,
  v_service.price,'scheduled','salon',(select auth.uid()),'new_on_arrival',
  'Encaixe da lista de espera'
 ) returning id into v_appointment_id;

 update public.appointment_waitlist
 set status='booked',matched_appointment_id=v_appointment_id,updated_at=clock_timestamp()
 where org_id=p_org_id and id=v_wait.id;
 return v_appointment_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.start_appointment_service_order(p_appointment_id uuid, p_existing_order_id uuid DEFAULT NULL::uuid, p_force_new boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_appt public.appointments%rowtype; v_order public.service_orders%rowtype; v_created boolean:=false; v_user uuid:=(select auth.uid());
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_appt from public.appointments where id=p_appointment_id for update;
  if not found then raise exception 'Agendamento não encontrado.'; end if;
 if private.has_org_role(v_appt.org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(v_appt.org_id, v_appt.branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
  if not coalesce((
    private.has_org_role(v_appt.org_id,array['owner','admin','manager','receptionist'])
    or private.professional_app_scope(v_appt.org_id)='all'
    or v_appt.professional_id=private.current_professional_id(v_appt.org_id)
  ),false) then raise exception 'Sem permissão para iniciar este atendimento.'; end if;
  if v_appt.status in ('cancelled','completed','no_show') then raise exception 'Este agendamento não pode iniciar atendimento.'; end if;
  if v_appt.service_id is null then raise exception 'Vincule um serviço ao agendamento antes de iniciar.'; end if;
  if p_existing_order_id is not null then
    select * into v_order from public.service_orders
     where org_id=v_appt.org_id and id=p_existing_order_id and customer_id=v_appt.customer_id
       and status in ('open','in_progress','partially_paid','awaiting_payment') for update;
    if not found then raise exception 'A comanda selecionada não está aberta para este cliente.'; end if;
  elsif not p_force_new and v_appt.service_order_id is not null then
    select * into v_order from public.service_orders where org_id=v_appt.org_id and id=v_appt.service_order_id
      and status in ('open','in_progress','partially_paid','awaiting_payment') for update;
  end if;
  if v_order.id is not null then
   if private.has_org_role(v_order.org_id, array['manager','receptionist'])
      and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
     raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
   end if;
  end if;
  if v_order.id is null then
    insert into public.service_orders(org_id,branch_id,customer_id,appointment_id,assigned_professional_id,status,notes,created_by,created_by_type)
    values(v_appt.org_id,v_appt.branch_id,v_appt.customer_id,v_appt.id,v_appt.professional_id,'in_progress',
      v_appt.notes,v_user,case when private.has_org_role(v_appt.org_id,array['professional']) then 'professional' else 'salon' end)
    returning * into v_order;
    v_created:=true;
  else
    update public.service_orders set status='in_progress',updated_at=now()
     where id=v_order.id and org_id=v_order.org_id returning * into v_order;
  end if;
  if not exists(select 1 from public.service_order_items where org_id=v_appt.org_id and source_appointment_id=v_appt.id) then
    insert into public.service_order_items(org_id,order_id,item_type,service_id,professional_id,source_appointment_id,description,quantity,unit_price,discount,total,performed_at,created_by)
    values(v_appt.org_id,v_order.id,'service',v_appt.service_id,v_appt.professional_id,v_appt.id,
      v_appt.service_name,1,v_appt.price,0,v_appt.price,now(),v_user);
  end if;
  update public.appointments set service_order_id=v_order.id,
    comanda_strategy=case when v_created then 'new_on_arrival' else 'reuse_open' end,
    status='in_progress',arrived_at=coalesce(arrived_at,now()),updated_at=now()
   where org_id=v_appt.org_id and id=v_appt.id;
  return jsonb_build_object('order_id',v_order.id,'order_number',v_order.order_number,'created',v_created,'reused',not v_created,'status',v_order.status);
end;
$function$;

CREATE OR REPLACE FUNCTION private.start_appointment_group_service_order(p_appointment_id uuid, p_existing_order_id uuid DEFAULT NULL::uuid, p_force_new boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_first public.appointments%rowtype;v_row record;v_existing uuid:=p_existing_order_id;v_distinct integer;v_result jsonb;v_count integer:=0;
begin
 if auth.uid() is null then raise exception 'Autenticação necessária.'; end if;
 select * into v_first from public.appointments where id=p_appointment_id;
 if not found then raise exception 'Agendamento não encontrado.'; end if;
 if private.has_org_role(v_first.org_id, array['manager','receptionist'])
    and not private.has_staff_branch_scope(v_first.org_id, v_first.branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if v_first.appointment_group_id is null then return public.start_appointment_service_order(p_appointment_id,p_existing_order_id,p_force_new); end if;
 if not coalesce((private.has_org_role(v_first.org_id,array['owner','admin','manager','receptionist'])
   or private.professional_app_scope(v_first.org_id)='all'
   or v_first.professional_id=private.current_professional_id(v_first.org_id)),false) then
  raise exception 'Sem permissão para iniciar este atendimento.';
 end if;
 if private.has_org_role(v_first.org_id, array['manager','receptionist']) and exists (
   select 1 from public.appointments member
   where member.org_id=v_first.org_id and member.appointment_group_id=v_first.appointment_group_id
     and member.status not in ('cancelled','completed','no_show')
     and not private.has_staff_branch_scope(member.org_id, member.branch_id)
 ) then raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501'; end if;
 select count(distinct service_order_id) into v_distinct from public.appointments
  where org_id=v_first.org_id and appointment_group_id=v_first.appointment_group_id and service_order_id is not null and status not in ('cancelled','completed','no_show');
 if v_distinct>1 then raise exception 'Os serviços deste grupo já estão ligados a comandas diferentes. Revise os vínculos antes de continuar.'; end if;
 if v_existing is null and not p_force_new then
  select service_order_id into v_existing from public.appointments
   where org_id=v_first.org_id and appointment_group_id=v_first.appointment_group_id and service_order_id is not null and status not in ('cancelled','completed','no_show')
   limit 1;
 end if;
 if p_existing_order_id is not null and v_existing is not null and p_existing_order_id<>v_existing then raise exception 'A comanda escolhida não corresponde ao grupo de atendimento.'; end if;
 for v_row in select id from public.appointments where org_id=v_first.org_id and appointment_group_id=v_first.appointment_group_id
   and status not in ('cancelled','completed','no_show') order by starts_at,id for update
 loop
  v_result:=public.start_appointment_service_order(v_row.id,v_existing,case when v_count=0 then p_force_new else false end);
  v_existing:=(v_result->>'order_id')::uuid;v_count:=v_count+1;
 end loop;
 if v_count=0 then raise exception 'Não há serviços ativos neste atendimento.'; end if;
 update public.appointment_groups set status='in_progress',updated_at=now() where org_id=v_first.org_id and id=v_first.appointment_group_id;
 return v_result||jsonb_build_object('service_count',v_count,'group_id',v_first.appointment_group_id);
end;
$function$;


-- Protege pacotes por unidade e conserva a leitura do catálogo compartilhado.
-- Gerente pode alterar apenas pacotes da unidade atribuída. Pacotes centrais
-- continuam disponíveis para consulta e são administrados pelos papéis globais.

create policy service_packages_staff_branch_scope on public.service_packages
as restrictive for select to authenticated
using (
  branch_id is null
  or not private.has_org_role(org_id, array['manager','receptionist'])
  or private.has_staff_branch_scope(org_id, branch_id)
);

create policy service_package_items_staff_branch_scope on public.service_package_items
as restrictive for select to authenticated
using (
  not private.has_org_role(org_id, array['manager','receptionist'])
  or exists (
    select 1 from public.service_packages package
    where package.org_id = service_package_items.org_id and package.id = service_package_items.package_id
      and (package.branch_id is null or private.has_staff_branch_scope(package.org_id, package.branch_id))
  )
);

CREATE OR REPLACE FUNCTION private.save_service_package(p_org_id uuid, p_branch_id uuid, p_name text, p_description text, p_reference_price numeric, p_items jsonb, p_package_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_id uuid;
 v_line record;
 v_service uuid;
 v_quantity integer;
 v_pause integer;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager']),false)
 then raise exception 'Seu perfil não pode gerenciar pacotes.' using errcode='42501'; end if;
 if private.has_org_role(p_org_id, array['manager']) and not private.has_staff_branch_scope(p_org_id, p_branch_id) then
   raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
 end if;
 if p_branch_id is not null and not exists(
  select 1 from public.branches b where b.org_id=p_org_id and b.id=p_branch_id and b.active
 ) then raise exception 'Selecione uma unidade ativa.' using errcode='22023'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 2 and 120 or char_length(coalesce(p_description,''))>1000
 then raise exception 'Confira o nome e a descrição do pacote.' using errcode='22023'; end if;
 if p_reference_price is not null and
   (p_reference_price::text in ('NaN','Infinity','-Infinity') or p_reference_price<0
    or p_reference_price<>round(p_reference_price,2) or p_reference_price>9999999999.99)
 then raise exception 'Informe preço de referência válido, com dois decimais.' using errcode='22023'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20
 then raise exception 'Adicione de um a vinte serviços ao pacote.' using errcode='22023'; end if;

 -- Valida integralmente antes de substituir a composição atual.
 for v_line in select value,ordinality from jsonb_array_elements(p_items) with ordinality loop
   if jsonb_typeof(v_line.value)<>'object'
     or coalesce(v_line.value->>'service_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or coalesce(v_line.value->>'quantity','') !~ '^[0-9]{1,2}$'
     or coalesce(v_line.value->>'pause_after_minutes','') !~ '^[0-9]{1,3}$'
   then raise exception 'Um item do pacote possui dados inválidos.' using errcode='22023'; end if;
   v_quantity:=(v_line.value->>'quantity')::integer;
   v_pause:=(v_line.value->>'pause_after_minutes')::integer;
   if v_quantity not between 1 and 20 or v_pause not between 0 and 720 then
     raise exception 'Quantidade ou pausa fora do limite permitido.' using errcode='22023';
   end if;
   select s.id into v_service from public.services s
    where s.org_id=p_org_id and s.id=(v_line.value->>'service_id')::uuid
      and s.active and (s.branch_id is null or s.branch_id=p_branch_id)
    for key share;
   if not found then raise exception 'O pacote contém serviço indisponível nesta unidade.' using errcode='22023'; end if;
 end loop;
 if p_package_id is null then
   insert into public.service_packages(org_id,branch_id,name,description,reference_price)
    values(p_org_id,p_branch_id,btrim(p_name),nullif(btrim(p_description),''),p_reference_price)
    returning id into v_id;
 else
   select p.id into v_id from public.service_packages p
    where p.org_id=p_org_id and p.id=p_package_id
      and (not private.has_org_role(p_org_id, array['manager'])
           or private.has_staff_branch_scope(p.org_id, p.branch_id))
    for update;
   if not found then raise exception 'O pacote selecionado não foi encontrado.' using errcode='22023'; end if;
   update public.service_packages set branch_id=p_branch_id,name=btrim(p_name),
    description=nullif(btrim(p_description),''),reference_price=p_reference_price,updated_at=now()
    where org_id=p_org_id and id=v_id;
   delete from public.service_package_items where org_id=p_org_id and package_id=v_id;
 end if;
 insert into public.service_package_items(org_id,package_id,service_id,sort_order,quantity,pause_after_minutes)
 select p_org_id,v_id,(value->>'service_id')::uuid,ordinality::integer,
   (value->>'quantity')::integer,(value->>'pause_after_minutes')::integer
 from jsonb_array_elements(p_items) with ordinality;
 return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION private.set_service_package_active(p_org_id uuid, p_package_id uuid, p_active boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_org_role(p_org_id,array['owner','admin','manager']),false)
 then raise exception 'Sem permissão para alterar pacotes.' using errcode='42501'; end if;
 if p_active is null then raise exception 'Informe a situação do pacote.' using errcode='22023'; end if;
 update public.service_packages p set active=p_active,updated_at=now()
 where p.org_id=p_org_id and p.id=p_package_id
   and (not private.has_org_role(p_org_id, array['manager'])
        or private.has_staff_branch_scope(p.org_id, p.branch_id))
 returning p.id into v_id;
 if v_id is null then raise exception 'Pacote não encontrado.' using errcode='22023'; end if;
 return v_id;
end;
$function$;


-- Restringe o cancelamento de despesas à unidade atribuída ao gerente.
-- A função privada é chamada pelo wrapper público existente; proprietário,
-- administrador e financeiro mantêm o escopo organizacional previsto.
create or replace function private.cancel_expense(p_expense_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_user uuid := (select auth.uid());
  v_exp public.expenses%rowtype;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then raise exception 'Despesa não encontrada.'; end if;
  if private.has_org_role(v_exp.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_exp.org_id, v_exp.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not private.has_org_role(v_exp.org_id, array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode cancelar despesas.';
  end if;
  if v_exp.status <> 'pending' then
    raise exception 'Somente despesas pendentes podem ser canceladas.';
  end if;
  update public.expenses set status = 'cancelled'
   where id = v_exp.id and status = 'pending';
  if not found then
    raise exception 'A despesa foi alterada por outra operação. Atualize e tente novamente.';
  end if;
  return jsonb_build_object('expense_id', v_exp.id, 'status', 'cancelled');
end;
$function$;

-- Cadastro local de clientes pelo profissional, restrito à unidade principal atribuída.
-- Não amplia RLS da carteira administrativa nem altera identidade global.
create or replace function private.professional_customer_branch(target_org uuid)
returns uuid language sql stable security definer set search_path = '' as $$
 select p.branch_id from public.professionals p
 join public.branches b on b.org_id=p.org_id and b.id=p.branch_id and b.active
 where p.org_id=target_org and p.id=private.current_professional_id(target_org)
 and auth.uid() is not null
$$;
revoke all on function private.professional_customer_branch(uuid) from public,anon,authenticated;

-- Lista somente nome e telefone dos clientes ativos da unidade atribuída.
create or replace function private.list_professional_unit_customers(target_org uuid, page_offset integer default 0)
returns table(id uuid,name text,phone text,branch_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare unit uuid := private.professional_customer_branch(target_org);
begin
 if unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if page_offset is null or page_offset<0 then raise exception 'Página inválida.' using errcode='22023'; end if;
 return query select c.id,c.name,c.phone,c.branch_id from public.customers c
 where c.org_id=target_org and c.branch_id=unit and c.active
 order by c.name,c.id limit 200 offset page_offset;
end $$;

-- Salva nome e WhatsApp, sem editar vínculos, identificadores ou cadastros compartilhados.
create or replace function private.save_professional_unit_customer(target_org uuid,target_customer uuid,customer_name text,customer_phone text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 unit uuid := private.professional_customer_branch(target_org);
 clean_name text := btrim(coalesce(customer_name,''));
 clean_phone text := regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g');
 saved public.customers%rowtype;
begin
 if unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if char_length(clean_name) not between 2 and 120 or clean_phone !~ '^[0-9]{10,11}$' then
  raise exception 'Nome ou telefone inválido.' using errcode='22023';
 end if;
 -- Serializa cadastros deste contrato por organização e telefone.
 perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||clean_phone,0));
 if exists(select 1 from public.customers c where c.org_id=target_org
  and (target_customer is null or c.id<>target_customer)
  and regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') in (clean_phone,'55'||clean_phone)) then
  raise exception 'Já existe um cadastro com este telefone. Consulte o salão.' using errcode='23505';
 end if;
 if target_customer is null then
  insert into public.customers(org_id,branch_id,name,phone)
  values(target_org,unit,clean_name,clean_phone) returning * into saved;
 else
  update public.customers c set name=clean_name,phone=clean_phone
  where c.org_id=target_org and c.branch_id=unit and c.id=target_customer and c.active
  returning * into saved;
 end if;
 if saved.id is null then raise exception 'Cliente não autorizado.' using errcode='42501'; end if;
 return jsonb_build_object('id',saved.id,'name',saved.name,'phone',saved.phone,'branch_id',saved.branch_id);
end $$;

create or replace function public.list_professional_unit_customers(target_org uuid,page_offset integer default 0)
returns table(id uuid,name text,phone text,branch_id uuid)
language sql stable security invoker set search_path = '' as $$
 select * from private.list_professional_unit_customers($1,$2)
$$;
create or replace function public.save_professional_unit_customer(target_org uuid,target_customer uuid,customer_name text,customer_phone text)
returns jsonb language sql security invoker set search_path = '' as $$
 select private.save_professional_unit_customer($1,$2,$3,$4)
$$;
revoke all on function private.list_professional_unit_customers(uuid,integer),public.list_professional_unit_customers(uuid,integer),private.save_professional_unit_customer(uuid,uuid,text,text),public.save_professional_unit_customer(uuid,uuid,text,text) from public,anon;
grant execute on function private.list_professional_unit_customers(uuid,integer),public.list_professional_unit_customers(uuid,integer),private.save_professional_unit_customer(uuid,uuid,text,text),public.save_professional_unit_customer(uuid,uuid,text,text) to authenticated;

-- Agendamento direto por cliente ativo da unidade principal atribuída.
-- O banco determina unidade, profissional, duração e preço; o trigger existente valida disponibilidade.
create or replace function private.create_professional_unit_appointment(target_org uuid,target_customer uuid,target_service uuid,local_start timestamp)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 professional uuid := private.current_professional_id(target_org);
 unit uuid := private.professional_customer_branch(target_org);
 customer public.customers%rowtype;
 service public.services%rowtype;
 salon_timezone text;
 starts timestamptz;
 new_id uuid;
begin
 if auth.uid() is null or professional is null or unit is null then
  raise exception 'Unidade não autorizada.' using errcode='42501';
 end if;
 select * into customer from public.customers c where c.org_id=target_org and c.id=target_customer and c.branch_id=unit and c.active;
 if not found then raise exception 'Cliente indisponível nesta unidade.' using errcode='42501'; end if;
 select s.* into service from public.services s join public.professional_services link on link.org_id=s.org_id and link.service_id=s.id
 where s.org_id=target_org and s.id=target_service and s.active and (s.branch_id is null or s.branch_id=unit) and link.professional_id=professional;
 if not found or service.duration_minutes<=0 then raise exception 'Serviço indisponível.' using errcode='23514'; end if;
 select o.timezone into salon_timezone from public.organizations o where o.id=target_org;
 starts := local_start at time zone salon_timezone;
 if starts is null or not isfinite(starts) or starts<=now() or (starts at time zone salon_timezone) is distinct from local_start then
  raise exception 'Informe um horário futuro válido.' using errcode='22023';
 end if;
 insert into public.appointments(org_id,branch_id,customer_id,professional_id,service_id,customer_name,customer_phone,service_name,professional_name,starts_at,ends_at,price,booking_source,created_by)
 select target_org,unit,customer.id,professional,service.id,customer.name,customer.phone,service.name,p.name,starts,starts+make_interval(mins=>service.duration_minutes),service.price,'professional',auth.uid()
 from public.professionals p where p.org_id=target_org and p.id=professional returning id into new_id;
 return jsonb_build_object('id',new_id,'starts_at',starts);
end $$;
create or replace function public.create_professional_unit_appointment(target_org uuid,target_customer uuid,target_service uuid,local_start timestamp)
returns jsonb language sql security invoker set search_path='' as $$
 select private.create_professional_unit_appointment($1,$2,$3,$4)
$$;
revoke all on function private.create_professional_unit_appointment(uuid,uuid,uuid,timestamp),public.create_professional_unit_appointment(uuid,uuid,uuid,timestamp) from public,anon;
grant execute on function private.create_professional_unit_appointment(uuid,uuid,uuid,timestamp),public.create_professional_unit_appointment(uuid,uuid,uuid,timestamp) to authenticated;

-- Gerenciamento do catálogo pelo profissional: autoria privada e escopo de unidade.
create table if not exists private.professional_service_authors(
 org_id uuid not null, service_id uuid not null, professional_id uuid not null,
 primary key(org_id,service_id),
 foreign key(org_id,service_id) references public.services(org_id,id) on delete cascade,
 foreign key(org_id,professional_id) references public.professionals(org_id,id) on delete cascade
);
alter table private.professional_service_authors enable row level security;
revoke all on private.professional_service_authors from public,anon,authenticated;

create or replace function private.list_professional_unit_services(target_org uuid,page_offset integer default 0)
returns table(id uuid,name text,category text,duration_minutes integer,price numeric,linked boolean,editable boolean)
language plpgsql stable security definer set search_path='' as $$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_customer_branch(target_org);
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if page_offset is null or page_offset<0 then raise exception 'Página inválida.' using errcode='22023'; end if;
 return query select s.id,s.name,s.category,s.duration_minutes,s.price,
 exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=s.id and l.professional_id=prof),
 (s.branch_id=unit and exists(select 1 from private.professional_service_authors a where a.org_id=target_org and a.service_id=s.id and a.professional_id=prof)
 and not exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=s.id and l.professional_id<>prof)) is true
 from public.services s where s.org_id=target_org and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit)
 order by s.name,s.id limit 200 offset page_offset;
end $$;

create or replace function private.save_professional_unit_service(target_org uuid,target_service uuid,service_name text,service_category text,service_minutes integer,service_price numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_customer_branch(target_org);
 clean_name text:=btrim(coalesce(service_name,'')); clean_category text:=btrim(coalesce(service_category,'')); saved uuid;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if char_length(clean_name) not between 2 and 120 or char_length(clean_category)>100 or service_minutes is null or service_minutes not between 1 and 1440 or service_price is null or service_price::text in ('NaN','Infinity','-Infinity') or service_price<0 or service_price>999999.99 or round(service_price,2)<>service_price then raise exception 'Dados do serviço inválidos.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||lower(clean_name),0));
 if exists(select 1 from public.services s where s.org_id=target_org and (s.branch_id is null or s.branch_id=unit) and s.active and lower(btrim(s.name))=lower(clean_name) and (target_service is null or s.id<>target_service)) then raise exception 'Serviço já cadastrado.' using errcode='23505'; end if;
 if target_service is null then
  insert into public.services(org_id,branch_id,name,category,duration_minutes,price) values(target_org,unit,clean_name,nullif(clean_category,''),service_minutes,service_price) returning id into saved;
  insert into private.professional_service_authors values(target_org,saved,prof);
  insert into public.professional_services(org_id,professional_id,service_id) values(target_org,prof,saved);
 else
  perform 1 from public.services s where s.org_id=target_org and s.id=target_service and s.branch_id=unit and s.active and s.archived_at is null for update;
  if not found or not exists(select 1 from private.professional_service_authors a where a.org_id=target_org and a.service_id=target_service and a.professional_id=prof)
   or exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=target_service and l.professional_id<>prof) then raise exception 'Edição não autorizada.' using errcode='42501'; end if;
  update public.services s set name=clean_name,category=nullif(clean_category,''),duration_minutes=service_minutes,price=service_price where s.org_id=target_org and s.id=target_service returning id into saved;
 end if;
 return saved;
end $$;

-- Desvincula apenas o próprio profissional; impede remover serviço com agenda futura ativa.
create or replace function private.set_professional_unit_service_link(target_org uuid,target_service uuid,link_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_customer_branch(target_org);
begin
 if auth.uid() is null or prof is null or unit is null or link_enabled is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 perform 1 from public.services s where s.org_id=target_org and s.id=target_service and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit) for update;
 if not found then raise exception 'Serviço não autorizado.' using errcode='42501'; end if;
 if link_enabled then
  insert into public.professional_services(org_id,professional_id,service_id) values(target_org,prof,target_service) on conflict do nothing;
 else
  if exists(select 1 from public.appointments a where a.org_id=target_org and a.professional_id=prof and a.service_id=target_service and a.ends_at>now() and a.status not in ('cancelled','completed','no_show')) then raise exception 'Há agendamentos ativos para este serviço.' using errcode='23514'; end if;
  delete from public.professional_services l where l.org_id=target_org and l.professional_id=prof and l.service_id=target_service;
 end if;
 return link_enabled;
end $$;

create or replace function public.list_professional_unit_services(target_org uuid,page_offset integer default 0)
returns table(id uuid,name text,category text,duration_minutes integer,price numeric,linked boolean,editable boolean)
language sql stable security invoker set search_path='' as $$ select * from private.list_professional_unit_services($1,$2) $$;
create or replace function public.save_professional_unit_service(target_org uuid,target_service uuid,service_name text,service_category text,service_minutes integer,service_price numeric)
returns uuid language sql security invoker set search_path='' as $$ select private.save_professional_unit_service($1,$2,$3,$4,$5,$6) $$;
create or replace function public.set_professional_unit_service_link(target_org uuid,target_service uuid,link_enabled boolean)
returns boolean language sql security invoker set search_path='' as $$ select private.set_professional_unit_service_link($1,$2,$3) $$;
revoke all on function private.list_professional_unit_services(uuid,integer),public.list_professional_unit_services(uuid,integer),private.save_professional_unit_service(uuid,uuid,text,text,integer,numeric),public.save_professional_unit_service(uuid,uuid,text,text,integer,numeric),private.set_professional_unit_service_link(uuid,uuid,boolean),public.set_professional_unit_service_link(uuid,uuid,boolean) from public,anon;
grant execute on function private.list_professional_unit_services(uuid,integer),public.list_professional_unit_services(uuid,integer),private.save_professional_unit_service(uuid,uuid,text,text,integer,numeric),public.save_professional_unit_service(uuid,uuid,text,text,integer,numeric),private.set_professional_unit_service_link(uuid,uuid,boolean),public.set_professional_unit_service_link(uuid,uuid,boolean) to authenticated;

-- Fluxo individual Agenda -> Comanda -> Caixa. Reutiliza o contrato do painel.
-- Não recebe valores, pagamentos ou identificadores de profissionais do navegador.
create or replace function private.professional_attendance_action(target_org uuid,target_appointment uuid,operation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 prof uuid:=private.current_professional_id(target_org);
 unit uuid:=private.professional_customer_branch(target_org);
 a public.appointments%rowtype;
 o public.service_orders%rowtype;
 opened jsonb;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 select * into a from public.appointments x where x.org_id=target_org and x.id=target_appointment and x.professional_id=prof and x.branch_id=unit for update;
 if not found then raise exception 'Atendimento não autorizado.' using errcode='42501'; end if;
 if a.appointment_group_id is not null then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='23514'; end if;
 if operation is null or operation not in ('start','finish') then raise exception 'Operação inválida.' using errcode='22023'; end if;
 if a.service_order_id is not null then
  select * into o from public.service_orders x where x.org_id=target_org and x.id=a.service_order_id and x.branch_id=unit and x.assigned_professional_id=prof and x.appointment_id=a.id and x.customer_id is not distinct from a.customer_id for update;
  if not found then raise exception 'Comanda compartilhada ou indisponível.' using errcode='42501'; end if;
  if exists(select 1 from public.appointments x where x.org_id=target_org and x.service_order_id=o.id and x.id<>a.id)
   or exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.professional_id is distinct from prof) then
    raise exception 'Comanda compartilhada: consulte a recepção.' using errcode='23514';
  end if;
  -- Repetição do pedido não recria comanda ou item.
  if operation='start' and a.status='in_progress' and o.status='in_progress' then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
  if operation='finish' and a.status='completed' and o.status in ('awaiting_payment','partially_paid','closed') then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
 end if;
 if operation='start' then
  if a.status not in ('scheduled','confirmed','arrived') or a.service_order_id is not null or a.service_id is null or a.customer_id is null then raise exception 'Agendamento indisponível para início.' using errcode='23514'; end if;
  -- O trigger legado usa preço atual; divergência requer revisão para não cobrar diferente do agendado.
  if not exists(select 1 from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof where s.org_id=target_org and s.id=a.service_id and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null) and s.price=a.price) then raise exception 'Confira o serviço e o preço com a recepção.' using errcode='23514'; end if;
  if exists(select 1 from public.service_order_items i where i.org_id=target_org and i.source_appointment_id=a.id) then raise exception 'Já existe lançamento para este atendimento.' using errcode='23514'; end if;
  opened:=private.start_appointment_service_order(a.id,null,false);
  return jsonb_build_object('id',a.id,'status','in_progress','order_id',opened->>'order_id','order_status',opened->>'status');
 end if;
 if a.status<>'in_progress' or o.id is null or o.status not in ('open','in_progress') then raise exception 'Atendimento indisponível para conclusão.' using errcode='23514'; end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=target_org and p.order_id=o.id) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514'; end if;
 if not exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.source_appointment_id=a.id and i.professional_id=prof) then raise exception 'Serviço do atendimento não encontrado.' using errcode='23514'; end if;
 update public.service_orders set status='awaiting_payment',updated_at=now() where org_id=target_org and id=o.id;
 update public.appointments set status='completed',updated_at=now() where org_id=target_org and id=a.id;
 return jsonb_build_object('id',a.id,'status','completed','order_id',o.id,'order_status','awaiting_payment');
end $$;

create or replace function public.professional_attendance_action(target_org uuid,target_appointment uuid,operation text)
returns jsonb language sql security invoker set search_path='' as $$ select private.professional_attendance_action($1,$2,$3) $$;
revoke all on function private.professional_attendance_action(uuid,uuid,text),public.professional_attendance_action(uuid,uuid,text) from public,anon;
grant execute on function private.professional_attendance_action(uuid,uuid,text),public.professional_attendance_action(uuid,uuid,text) to authenticated;

-- Permissão temporária e privada para mutações específicas já validadas pelo RPC.
-- Não usa GUC de sessão (configurável pelo cliente). Cada autorização é vinculada à transação e ao item.
create table if not exists private.professional_order_item_authorizations(
 transaction_id bigint not null, item_id uuid not null, org_id uuid not null,
 order_id uuid not null, actor_id uuid not null, operation text not null,
 primary key(transaction_id,item_id,operation)
);
alter table private.professional_order_item_authorizations enable row level security;
revoke all on private.professional_order_item_authorizations from public,anon,authenticated;

create or replace function private.enforce_professional_service_order_item()
returns trigger language plpgsql security definer set search_path='' as $$
declare service_name text; service_price numeric; prof uuid;
begin
 if private.has_org_role(new.org_id,array['professional']) then
  prof:=private.current_professional_id(new.org_id);
  if prof is null or new.professional_id is distinct from prof then raise exception 'Item não autorizado.' using errcode='42501'; end if;
  if exists(select 1 from private.professional_order_item_authorizations a
    where a.transaction_id=txid_current() and a.item_id=new.id and a.org_id=new.org_id and a.order_id=new.order_id and a.actor_id=auth.uid() and a.operation=tg_op) then
   return new;
  end if;
  -- Escritas legadas continuam limitadas a serviços com preço do catálogo.
  if new.item_type<>'service' or new.service_id is null then raise exception 'Profissionais só podem registrar serviços realizados.' using errcode='42501'; end if;
  select s.name,s.price into service_name,service_price from public.services s where s.org_id=new.org_id and s.id=new.service_id and s.active;
  if service_name is null then raise exception 'Serviço indisponível.' using errcode='23514'; end if;
  new.description:=service_name;new.quantity:=1;new.unit_price:=service_price;new.discount:=0;new.total:=service_price;new.created_by:=auth.uid();new.performed_at:=coalesce(new.performed_at,now());
 end if;
 return new;
end $$;

-- Reutiliza a API existente; preço, unidade e autoria jamais vêm do cliente.
create or replace function private.professional_order_action(target_org uuid,unit uuid,order_key uuid,operation text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.professionals%rowtype; o public.service_orders%rowtype; item public.service_order_items%rowtype;
 product public.products%rowtype; service public.services%rowtype; q numeric; d numeric; new_id uuid;
begin
 select * into p from public.professionals x where x.org_id=target_org and x.id=private.current_professional_id(target_org) and x.can_edit_own_orders;
 if auth.uid() is null or p.id is null then raise exception 'Comanda não autorizada.' using errcode='42501'; end if;
 if not exists(select 1 from public.branches b where b.id=unit and b.org_id=target_org and b.active and (p.branch_id=b.id or (p.branch_id is null and (b.is_main or unit=any(p.additional_branch_ids))))) then raise exception 'Unidade indisponível.' using errcode='42501'; end if;
 select * into o from public.service_orders x where x.org_id=target_org and x.id=order_key and x.branch_id=unit and x.assigned_professional_id=p.id and x.status in ('open','in_progress') for update;
 if o.id is null then raise exception 'Comanda não autorizada ou indisponível.' using errcode='42501'; end if;
 if exists(select 1 from public.service_order_payments x where x.order_id=o.id and x.org_id=target_org) then raise exception 'Comanda com movimentação financeira.' using errcode='23514'; end if;
 case operation
 when 'products' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'price',x.sale_price) order by x.name),'[]') from public.products x where x.org_id=target_org and x.active and (x.branch_id=unit or x.branch_id is null));
 when 'service' then
  select s.* into service from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=p.id
   where s.org_id=target_org and s.id=(payload->>'service')::uuid and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null) for share of s;
  if service.id is null then raise exception 'Serviço não autorizado.' using errcode='42501'; end if;
  insert into public.service_order_items(org_id,order_id,item_type,service_id,professional_id,description,quantity,unit_price,discount,total,performed_at,created_by)
   values(target_org,o.id,'service',service.id,p.id,service.name,1,service.price,0,service.price,now(),auth.uid());
 when 'product' then
  select * into product from public.products x where x.org_id=target_org and x.id=(payload->>'product')::uuid and x.active and (x.branch_id=unit or x.branch_id is null) for share;
  if product.id is null then raise exception 'Produto não autorizado.' using errcode='42501'; end if;
  if product.stock_quantity<1 then raise exception 'Produto sem estoque.' using errcode='23514'; end if;
  new_id:=gen_random_uuid();
  insert into private.professional_order_item_authorizations values(txid_current(),new_id,target_org,o.id,auth.uid(),'INSERT');
  insert into public.service_order_items(id,org_id,order_id,item_type,product_id,professional_id,description,quantity,unit_price,discount,total,created_by)
   values(new_id,target_org,o.id,'product',product.id,p.id,product.name,1,product.sale_price,0,product.sale_price,auth.uid());
  delete from private.professional_order_item_authorizations x where x.transaction_id=txid_current() and x.item_id=new_id and x.operation='INSERT';
 when 'edit','remove' then
  select * into item from public.service_order_items x where x.org_id=target_org and x.order_id=o.id and x.id=(payload->>'id')::uuid and x.professional_id=p.id for update;
  if item.id is null then raise exception 'Item não autorizado.' using errcode='42501'; end if;
  if operation='remove' then
   if item.source_appointment_id is not null then raise exception 'Serviço original do atendimento deve ser preservado.' using errcode='23514'; end if;
   delete from public.service_order_items x where x.id=item.id;
  else
   q:=(payload->>'quantity')::numeric;d:=(payload->>'discount')::numeric;
   if q is null or q::text in ('NaN','Infinity','-Infinity') or q not between 1 and 999 or q<>trunc(q) or d is null or d::text in ('NaN','Infinity','-Infinity') or d not between 0 and q*item.unit_price or d<>round(d,2) then raise exception 'Quantidade ou desconto inválido.' using errcode='22023'; end if;
   if item.source_appointment_id is not null and q<>item.quantity then raise exception 'Quantidade do serviço agendado deve ser preservada.' using errcode='23514'; end if;
   if item.item_type='product' and not exists(select 1 from public.products x where x.org_id=target_org and x.id=item.product_id and x.active and (x.branch_id=unit or x.branch_id is null) and x.stock_quantity>=q) then raise exception 'Estoque insuficiente.' using errcode='23514'; end if;
   insert into private.professional_order_item_authorizations values(txid_current(),item.id,target_org,o.id,auth.uid(),'UPDATE');
   update public.service_order_items x set quantity=q,discount=d,total=round(q*item.unit_price-d,2) where x.id=item.id;
   delete from private.professional_order_item_authorizations x where x.transaction_id=txid_current() and x.item_id=item.id and x.operation='UPDATE';
  end if;
 when 'cancel' then
  if exists(select 1 from public.service_order_items x where x.org_id=target_org and x.order_id=o.id and x.professional_id is distinct from p.id)
   or exists(select 1 from public.appointments x where x.org_id=target_org and x.service_order_id=o.id and (x.professional_id is distinct from p.id or x.appointment_group_id is not null or x.status='completed')) then raise exception 'Comanda compartilhada ou concluída: consulte a recepção.' using errcode='23514'; end if;
  update public.service_orders x set status='cancelled',updated_at=now() where x.id=o.id and x.org_id=target_org;
 else raise exception 'Operação indisponível.' using errcode='22023';
 end case;
 return jsonb_build_object('id',o.id);
end $$;
revoke all on function private.professional_order_action(uuid,uuid,uuid,text,jsonb),public.professional_order_action(uuid,uuid,uuid,text,jsonb) from public,anon;
grant execute on function private.professional_order_action(uuid,uuid,uuid,text,jsonb),public.professional_order_action(uuid,uuid,uuid,text,jsonb) to authenticated;

-- Cálculo incremental em centavos para uma mesma taxa registrada.
-- Preserva valores anteriores, incluindo repasses. Taxas distintas são apuradas separadamente.
-- Não gera débitos corretivos automáticos para divergências históricas.
create or replace function private.incremental_commission_amount(target_org uuid,target_item uuid,applied_rate numeric,new_base numeric)
returns numeric language sql stable security invoker set search_path='' as $$
 select greatest(round((coalesce(sum(c.base_amount),0)+new_base)*applied_rate/100,2)-coalesce(sum(c.amount),0),0)
 from public.commissions c
 where c.org_id=target_org and c.service_order_item_id=target_item and c.service_order_payment_id is not null
 and c.rate=applied_rate and c.status<>'cancelled'
$$;
revoke all on function private.incremental_commission_amount(uuid,uuid,numeric,numeric) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.accrue_partial_service_order_commissions(p_order_id uuid, p_payment_id uuid, p_amount numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_order public.service_orders%rowtype;v_item record;v_items_subtotal numeric;
 v_base_total numeric;v_prior_base numeric;v_base numeric;v_rate numeric;v_received numeric;
 v_enabled boolean:=false;v_default_rate numeric;
begin
 select * into v_order from public.service_orders where id=p_order_id for update;
 if not found or v_order.total<=0 then raise exception 'Comanda inválida para cálculo de comissão.'; end if;
 select coalesce(sum(total),0) into v_items_subtotal from public.service_order_items where org_id=v_order.org_id and order_id=v_order.id;
 if v_items_subtotal<=0 then return; end if;
 select coalesce(sum(amount),0) into v_received from public.service_order_payments where org_id=v_order.org_id and order_id=v_order.id and status='confirmed';
 for v_item in select * from public.service_order_items where org_id=v_order.org_id and order_id=v_order.id order by created_at,id loop
  if v_item.professional_id is null then continue; end if;
  v_base_total:=round(greatest(v_item.total,0)*v_order.total/v_items_subtotal,2);
  select coalesce(sum(c.base_amount),0) into v_prior_base from public.commissions c
   where c.org_id=v_order.org_id and c.service_order_item_id=v_item.id and c.service_order_payment_id is not null;
  -- Base acumulada arredondada menos a base já registrada, sem retroagir lançamentos.
  v_base:=greatest(least(v_base_total,round(v_base_total*v_received/v_order.total,2))-v_prior_base,0);
  if v_base<=0 then continue; end if;
  if v_item.item_type='service' then
   v_rate:=null;
   select cr.rate into v_rate from public.commission_rules cr
    where cr.org_id=v_order.org_id and cr.active=true and cr.item_type='service' and cr.product_id is null
      and (cr.professional_id=v_item.professional_id or cr.professional_id is null)
      and (cr.service_id=v_item.service_id or cr.service_id is null)
    order by (cr.professional_id is not null) desc,(cr.service_id is not null) desc limit 1;
   if v_rate is null then select commission_rate into v_rate from public.professionals where org_id=v_order.org_id and id=v_item.professional_id; end if;
  elsif v_item.item_type='product' then
   v_enabled:=false;v_default_rate:=null;
   select coalesce((setting_value->>'enabled')::boolean,false),nullif(setting_value->>'default_rate','')::numeric
    into v_enabled,v_default_rate from public.app_settings
    where org_id=v_order.org_id and setting_key='product_commission'
      and (branch_id is null or branch_id is not distinct from v_order.branch_id)
    order by (branch_id is not null) desc limit 1;
   if not coalesce(v_enabled,false) then continue; end if;
   v_rate:=null;
   select cr.rate into v_rate from public.commission_rules cr
    where cr.org_id=v_order.org_id and cr.active=true and cr.item_type='product' and cr.service_id is null
      and (cr.professional_id=v_item.professional_id or cr.professional_id is null)
      and (cr.product_id=v_item.product_id or cr.product_id is null)
    order by (cr.professional_id is not null) desc,(cr.product_id is not null) desc limit 1;
   if v_rate is null then select coalesce(v_default_rate,commission_rate) into v_rate from public.professionals where org_id=v_order.org_id and id=v_item.professional_id; end if;
  end if;
  insert into public.commissions(org_id,professional_id,appointment_id,service_order_item_id,service_order_payment_id,item_type,base_amount,rate,amount,status)
  values(v_order.org_id,v_item.professional_id,coalesce(v_item.source_appointment_id,v_order.appointment_id),v_item.id,p_payment_id,v_item.item_type,v_base,coalesce(v_rate,0),private.incremental_commission_amount(v_order.org_id,v_item.id,coalesce(v_rate,0),v_base),'pending');
 end loop;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.register_service_order_payment(p_order_id uuid, p_amount numeric, p_payment_method text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.service_orders%rowtype;
  v_payment_id uuid;
  v_cash_id uuid;
  v_cash_movement_id uuid;
  v_sale_id uuid;
  v_paid numeric;
  v_rate numeric;
  v_default_product_rate numeric;
  v_product_commission_enabled boolean := false;
  v_item record;
  v_product public.products%rowtype;
  v_user uuid := (select auth.uid());
  v_closed boolean := false;
  v_items_subtotal numeric := 0;
  v_item_base_total numeric := 0;
  v_item_base numeric := 0;
  v_prior_base numeric := 0;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<=0 or p_amount<>round(p_amount,2) then raise exception 'Informe um valor positivo com até duas casas decimais.' using errcode='22023'; end if;
  if p_payment_method is null or p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
    raise exception 'Forma de pagamento inválida.';
  end if;

  select * into v_order from public.service_orders where id = p_order_id for update;
  if not found then raise exception 'Comanda não encontrada.'; end if;

  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not coalesce((
    private.has_org_role(v_order.org_id,array['owner','admin','manager','receptionist'])
    or private.professional_app_scope(v_order.org_id) = 'all'
  ),false) then raise exception 'Sem permissão para receber pagamento.' using errcode='42501'; end if;
  if v_order.status in ('cancelled','closed') then raise exception 'Esta comanda não aceita pagamentos.'; end if;
  if v_order.total <= 0 then raise exception 'Adicione serviços ou produtos antes de receber.'; end if;

  select coalesce(sum(amount),0) into v_paid
    from public.service_order_payments
   where org_id = v_order.org_id and order_id = v_order.id and status = 'confirmed';
  if p_amount > v_order.total - v_paid then
    raise exception 'O pagamento ultrapassa o saldo da comanda.';
  end if;

  select id into v_cash_id
    from public.cash_registers
   where org_id = v_order.org_id
     and status = 'open'
     and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist'])))
   order by (branch_id is not null) desc,opened_at desc
   limit 1 for update;
  if v_cash_id is null then raise exception 'Abra o Caixa antes de receber pagamentos.'; end if;

  insert into public.service_order_payments(
    org_id,order_id,branch_id,cash_register_id,amount,payment_method,status,paid_at,created_by
  ) values (
    v_order.org_id,v_order.id,v_order.branch_id,v_cash_id,p_amount,p_payment_method,'confirmed',now(),v_user
  ) returning id into v_payment_id;

  -- Cada recebimento gera sua própria entrada no Caixa, inclusive pagamentos parciais.
  insert into public.cash_movements(
    org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by
  ) values (
    v_order.org_id,v_order.branch_id,v_cash_id,v_order.id,'income','service_order',
    'Recebimento da comanda #' || v_order.order_number,p_amount,p_payment_method,v_user
  ) returning id into v_cash_movement_id;

  update public.service_order_payments set cash_movement_id = v_cash_movement_id where id = v_payment_id;
  v_paid := v_paid + p_amount;

  if v_paid = v_order.total then
    insert into public.sales(
      org_id,branch_id,customer_id,appointment_id,status,subtotal,discount,total,payment_method,notes,sold_at,created_by
    ) values (
      v_order.org_id,v_order.branch_id,v_order.customer_id,v_order.appointment_id,
      'paid',v_order.subtotal,v_order.discount,v_order.total,'multiple',
      'Fechamento da comanda #' || v_order.order_number,now(),v_user
    ) returning id into v_sale_id;

    select coalesce(sum(total),0) into v_items_subtotal
      from public.service_order_items where org_id=v_order.org_id and order_id=v_order.id;
    for v_item in
      select * from public.service_order_items
       where org_id = v_order.org_id and order_id = v_order.id
       order by created_at,id
    loop
      v_item_base_total := case when v_items_subtotal>0
        then round(greatest(v_item.total,0)*v_order.total/v_items_subtotal,2) else 0 end;
      select coalesce(sum(c.base_amount),0) into v_prior_base
        from public.commissions c
       where c.org_id=v_order.org_id and c.service_order_item_id=v_item.id
         and c.service_order_payment_id is not null;
      v_item_base := greatest(v_item_base_total-v_prior_base,0);
      insert into public.sale_items(
        org_id,sale_id,product_id,service_id,description,quantity,unit_price,discount,total
      ) values (
        v_order.org_id,v_sale_id,v_item.product_id,v_item.service_id,v_item.description,
        v_item.quantity,v_item.unit_price,v_item.discount,v_item.total
      );

      if v_item.item_type = 'product' and v_item.product_id is not null then
        select * into v_product from public.products
         where org_id = v_order.org_id and id = v_item.product_id for update;
        if not found or v_product.stock_quantity < v_item.quantity then
          raise exception 'Estoque insuficiente para o produto %.',v_item.description;
        end if;
        update public.products
           set stock_quantity = stock_quantity - v_item.quantity, updated_at = now()
         where org_id = v_order.org_id and id = v_item.product_id;
        insert into public.inventory_movements(
          org_id,branch_id,product_id,movement_type,quantity,unit_cost,reason,reference_id,created_by
        ) values (
          v_order.org_id,v_order.branch_id,v_item.product_id,'out',v_item.quantity,v_product.cost_price,
          'Venda pela comanda #' || v_order.order_number,v_order.id,v_user
        );

        if v_item.professional_id is not null then
          v_product_commission_enabled := false;
          v_default_product_rate := null;
          select coalesce((setting_value->>'enabled')::boolean,false),
                 nullif(setting_value->>'default_rate','')::numeric
            into v_product_commission_enabled,v_default_product_rate
            from public.app_settings
           where org_id = v_order.org_id
             and setting_key = 'product_commission'
             and (branch_id is null or branch_id is not distinct from v_order.branch_id)
           order by (branch_id is not null) desc
           limit 1;

          if coalesce(v_product_commission_enabled,false) then
            v_rate := null;
            select cr.rate into v_rate
              from public.commission_rules cr
             where cr.org_id = v_order.org_id
               and cr.active = true
               and cr.item_type = 'product'
               and cr.service_id is null
               and (cr.professional_id = v_item.professional_id or cr.professional_id is null)
               and (cr.product_id = v_item.product_id or cr.product_id is null)
             order by (cr.professional_id is not null) desc,
                      (cr.product_id is not null) desc
             limit 1;
            if v_rate is null then
              select coalesce(v_default_product_rate,commission_rate) into v_rate
                from public.professionals
               where org_id = v_order.org_id and id = v_item.professional_id;
            end if;

            insert into public.commissions(
              org_id,professional_id,sale_id,appointment_id,service_order_item_id,service_order_payment_id,
              item_type,base_amount,rate,amount,status
            ) values (
              v_order.org_id,v_item.professional_id,v_sale_id,v_order.appointment_id,v_item.id,v_payment_id,
              'product',v_item_base,coalesce(v_rate,0),
              private.incremental_commission_amount(v_order.org_id,v_item.id,coalesce(v_rate,0),v_item_base),'pending'
            ) on conflict (org_id,service_order_item_id,service_order_payment_id)
              where service_order_item_id is not null and service_order_payment_id is not null do nothing;
          end if;
        end if;

      elsif v_item.item_type = 'service' and v_item.professional_id is not null then
        v_rate := null;
        select cr.rate into v_rate
          from public.commission_rules cr
         where cr.org_id = v_order.org_id
           and cr.active = true
           and cr.item_type = 'service'
           and cr.product_id is null
           and (cr.professional_id = v_item.professional_id or cr.professional_id is null)
           and (cr.service_id = v_item.service_id or cr.service_id is null)
         order by (cr.professional_id is not null) desc,
                  (cr.service_id is not null) desc
         limit 1;
        if v_rate is null then
          select commission_rate into v_rate
            from public.professionals
           where org_id = v_order.org_id and id = v_item.professional_id;
        end if;

        insert into public.commissions(
          org_id,professional_id,sale_id,appointment_id,service_order_item_id,service_order_payment_id,
          item_type,base_amount,rate,amount,status
        ) values (
          v_order.org_id,v_item.professional_id,v_sale_id,coalesce(v_item.source_appointment_id,v_order.appointment_id),v_item.id,v_payment_id,
          'service',v_item_base,coalesce(v_rate,0),
          private.incremental_commission_amount(v_order.org_id,v_item.id,coalesce(v_rate,0),v_item_base),'pending'
        ) on conflict (org_id,service_order_item_id,service_order_payment_id)
          where service_order_item_id is not null and service_order_payment_id is not null do nothing;
      end if;
    end loop;

    update public.commissions c set sale_id=v_sale_id
     where c.org_id=v_order.org_id
       and c.service_order_item_id in (
         select i.id from public.service_order_items i
          where i.org_id=v_order.org_id and i.order_id=v_order.id
       );
    update public.cash_movements cm
       set sale_id = v_sale_id
     where cm.org_id = v_order.org_id
       and cm.id in (
         select p.cash_movement_id from public.service_order_payments p
          where p.org_id = v_order.org_id and p.order_id = v_order.id and p.cash_movement_id is not null
       );

    update public.service_orders
       set status = 'closed',sale_id = v_sale_id,closed_at = now(),updated_at = now()
     where org_id = v_order.org_id and id = v_order.id;
    update public.appointments
       set status = 'completed',completed_at = coalesce(completed_at,now()),updated_at = now()
     where org_id = v_order.org_id
       and service_order_id = v_order.id
       and status not in ('cancelled','completed');
    v_closed := true;
  else
    perform private.accrue_partial_service_order_commissions(v_order.id,v_payment_id,p_amount);
    update public.service_orders
       set status = 'partially_paid',updated_at = now()
     where org_id = v_order.org_id and id = v_order.id;
  end if;

  return jsonb_build_object(
    'payment_id',v_payment_id,'cash_movement_id',v_cash_movement_id,'sale_id',v_sale_id,
    'paid_total',v_paid,'balance',greatest(v_order.total-v_paid,0),'closed',v_closed
  );
end;
$function$
;

-- Protege repasse por unidade e coordena devolução com bloqueio de comissões.
CREATE OR REPLACE FUNCTION private.pay_professional_commissions(p_org_id uuid, p_professional_id uuid, p_commission_ids uuid[], p_payment_method text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=(select auth.uid());
  v_branch_id uuid;
  v_register_id uuid;
  v_payout_id uuid;
  v_cash_movement_id uuid;
  v_amount numeric(12,2):=0;
  v_count integer:=0;
  v_expected integer;
  v_comm record;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if p_commission_ids is null or cardinality(p_commission_ids)=0 then
    raise exception 'Selecione pelo menos uma comissão.';
  end if;
  if cardinality(p_commission_ids)<>(select count(distinct item) from unnest(p_commission_ids) as u(item)) then
    raise exception 'A seleção contém comissões repetidas.';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
    raise exception 'Forma de pagamento inválida.';
  end if;
  if not private.has_org_role(p_org_id,array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode pagar comissões.';
  end if;

  select count(*) into v_expected from unnest(p_commission_ids);
  select p.branch_id into v_branch_id from public.professionals p
   where p.org_id=p_org_id and p.id=p_professional_id and p.active=true;
  if not found then raise exception 'Profissional não encontrado ou inativo.'; end if;

  -- Gerentes só repassam comissões com origem comprovada na sua unidade.
  -- Casos centrais, legados sem origem ou profissional transferido exigem administração/financeiro.
  if private.has_org_role(p_org_id,array['manager'])
     and (v_branch_id is null or not private.has_staff_branch_scope(p_org_id,v_branch_id)) then
    raise exception 'Sem permissão para pagar comissões nesta unidade.' using errcode='42501';
  end if;

  for v_comm in
    select c.id,c.amount
      from public.commissions c
     where c.org_id=p_org_id and c.professional_id=p_professional_id
       and c.id=any(p_commission_ids)
       and c.status in ('pending','approved')
       and c.payout_id is null
       and (not private.has_org_role(p_org_id,array['manager']) or exists (
         select 1 from public.service_order_payments pay
         join public.service_order_items i on i.org_id=pay.org_id and i.order_id=pay.order_id
         where pay.org_id=c.org_id and pay.id=c.service_order_payment_id
           and i.id=c.service_order_item_id and pay.status='confirmed'
           and pay.branch_id=v_branch_id
       ))
     order by c.created_at,c.id
     for update
  loop
    v_count:=v_count+1;
    v_amount:=v_amount+v_comm.amount;
  end loop;
  if v_count<>v_expected then
    raise exception 'Uma ou mais comissões não estão pendentes, pertencem a outro profissional ou já foram pagas.';
  end if;
  if v_amount<=0 then raise exception 'O valor total das comissões deve ser maior que zero.'; end if;

  select cr.id into v_register_id
    from public.cash_registers cr
   where cr.org_id=p_org_id and cr.status='open'
     and (cr.branch_id is not distinct from v_branch_id or (cr.branch_id is null and not private.has_org_role(p_org_id,array['manager'])))
   order by (cr.branch_id is not null) desc,cr.opened_at desc
   limit 1 for update;
  if v_register_id is null then raise exception 'Abra o Caixa da unidade antes de pagar comissões.'; end if;

  insert into public.commission_payouts(
    org_id,professional_id,branch_id,cash_register_id,amount,payment_method,notes,paid_by
  ) values(
    p_org_id,p_professional_id,v_branch_id,v_register_id,v_amount,p_payment_method,
    nullif(btrim(p_notes),''),v_user
  ) returning id into v_payout_id;

  insert into public.cash_movements(
    org_id,branch_id,cash_register_id,movement_type,category,description,amount,payment_method,created_by
  ) values(
    p_org_id,v_branch_id,v_register_id,'expense','professional_commission',
    'Pagamento de comissão ao profissional',v_amount,p_payment_method,v_user
  ) returning id into v_cash_movement_id;

  update public.commission_payouts set cash_movement_id=v_cash_movement_id
   where org_id=p_org_id and id=v_payout_id;

  for v_comm in
    select c.id,c.amount
      from public.commissions c
     where c.org_id=p_org_id and c.professional_id=p_professional_id
       and c.id=any(p_commission_ids)
     order by c.created_at,c.id
  loop
    insert into public.commission_payout_items(org_id,payout_id,commission_id,amount)
    values(p_org_id,v_payout_id,v_comm.id,v_comm.amount);
  end loop;

  update public.commissions
     set status='paid',paid_at=clock_timestamp(),payout_id=v_payout_id
   where org_id=p_org_id and professional_id=p_professional_id
     and id=any(p_commission_ids) and status in ('pending','approved') and payout_id is null;

  return jsonb_build_object(
    'payout_id',v_payout_id,'cash_movement_id',v_cash_movement_id,
    'professional_id',p_professional_id,'amount',v_amount,
    'commission_count',v_count,'paid_at',clock_timestamp()
  );
end;
$function$

;
CREATE OR REPLACE FUNCTION private.refund_service_order(p_order_id uuid, p_return_stock boolean DEFAULT true, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=(select auth.uid()); v_order public.service_orders%rowtype; v_register uuid; v_payment record;
        v_item record; v_move uuid; v_total numeric:=0; v_count int:=0; v_returned int:=0;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  select * into v_order from public.service_orders where id=p_order_id for update;
  if not found then raise exception 'Comanda não encontrada.'; end if;
  if private.has_org_role(v_order.org_id, array['manager','receptionist'])
     and not private.has_staff_branch_scope(v_order.org_id, v_order.branch_id) then
    raise exception 'Sem permissão para operar nesta unidade.' using errcode = '42501';
  end if;
  if not private.has_org_role(v_order.org_id,array['owner','admin','manager','finance']) then
    raise exception 'Somente administração ou financeiro pode devolver uma comanda paga.'; end if;
  if v_order.status<>'closed' then raise exception 'A devolução se aplica somente a comandas quitadas. Para as demais, use o cancelamento.'; end if;
  -- Bloqueia os mesmos registros que o repasse, em ordem determinística,
  -- antes de verificar pagamento. Evita estornar enquanto um repasse é confirmado.
  perform c.id from public.commissions c
   join public.service_order_items i on i.org_id=c.org_id and i.id=c.service_order_item_id
   where i.org_id=v_order.org_id and i.order_id=v_order.id
   order by c.created_at,c.id for update of c;
  if exists(select 1 from public.commissions c join public.service_order_items i on i.org_id=c.org_id and i.id=c.service_order_item_id
             where i.org_id=v_order.org_id and i.order_id=v_order.id and (c.status='paid' or c.payout_id is not null)) then
    raise exception 'Há comissões já pagas desta comanda. Faça o ajuste com o profissional antes da devolução.'; end if;
  select id into v_register from public.cash_registers
   where org_id=v_order.org_id and (branch_id is not distinct from v_order.branch_id or (branch_id is null and not private.has_org_role(v_order.org_id, array['manager','receptionist']))) and status='open'
   order by (branch_id is not null) desc,opened_at desc limit 1 for update;
  if v_register is null then raise exception 'Abra o Caixa para registrar a devolução.'; end if;
  for v_payment in select * from public.service_order_payments
                    where org_id=v_order.org_id and order_id=v_order.id and status='confirmed' order by paid_at,id for update loop
    insert into public.cash_movements(org_id,branch_id,cash_register_id,service_order_id,movement_type,category,description,amount,payment_method,created_by)
    values(v_order.org_id,v_order.branch_id,v_register,v_order.id,'expense','service_order_refund',
           'Devolução da Comanda #'||v_order.order_number||coalesce(' · '||nullif(btrim(p_reason),''),''),v_payment.amount,v_payment.payment_method,v_user)
    returning id into v_move;
    update public.service_order_payments set status='refunded',refund_cash_movement_id=v_move,refunded_at=clock_timestamp(),refunded_by=v_user
     where id=v_payment.id;
    v_total:=v_total+v_payment.amount; v_count:=v_count+1;
  end loop;
  update public.commissions c set status='cancelled'
   where c.org_id=v_order.org_id and c.status in ('pending','approved')
     and c.service_order_item_id in (select i.id from public.service_order_items i where i.org_id=v_order.org_id and i.order_id=v_order.id);
  if v_order.sale_id is not null then
    update public.sales set status='refunded' where org_id=v_order.org_id and id=v_order.sale_id;
  end if;
  if coalesce(p_return_stock,true) then
    for v_item in select * from public.service_order_items
                   where org_id=v_order.org_id and order_id=v_order.id and item_type='product' and product_id is not null loop
      update public.products set stock_quantity=stock_quantity+v_item.quantity,updated_at=clock_timestamp()
       where org_id=v_order.org_id and id=v_item.product_id;
      insert into public.inventory_movements(org_id,branch_id,product_id,movement_type,quantity,reason,reference_id,created_by)
      values(v_order.org_id,v_order.branch_id,v_item.product_id,'in',v_item.quantity,'Devolução da comanda #'||v_order.order_number,v_order.id,v_user);
      v_returned:=v_returned+1;
    end loop;
  end if;
  update public.service_orders set status='cancelled',updated_at=clock_timestamp() where id=v_order.id;
  return jsonb_build_object('order_id',v_order.id,'status','cancelled','refunded_amount',v_total,'refunded_payments',v_count,'returned_products',v_returned);
end $function$

;

-- Contrato opt-in de recebimento idempotente: não altera a RPC legada.
-- A chave deve representar uma intenção de recebimento, e ser reutilizada em tentativas da mesma operação.
create table private.service_order_payment_requests (
 org_id uuid not null, order_id uuid not null, actor_id uuid not null, request_id uuid not null,
 amount numeric(14,2) not null, payment_method text not null, result jsonb not null,
 created_at timestamptz not null default now(),
 primary key(org_id,order_id,actor_id,request_id),
 foreign key(org_id,order_id) references public.service_orders(org_id,id) on delete cascade
);
alter table private.service_order_payment_requests enable row level security;
revoke all on private.service_order_payment_requests from public,anon,authenticated;

create function private.register_service_order_payment_once(p_order_id uuid,p_amount numeric,p_payment_method text,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target public.service_orders%rowtype; prior private.service_order_payment_requests%rowtype; response jsonb;
begin
 if actor is null or p_request_id is null then raise exception 'Autenticação e identificador da operação obrigatórios.' using errcode='42501';end if;
 if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>999999999999.99 then
  raise exception 'Informe um valor positivo com até duas casas decimais.' using errcode='22023';
 end if;
 if p_payment_method is null or p_payment_method not in ('cash','pix','credit_card','debit_card','transfer','voucher','other') then
  raise exception 'Forma de pagamento inválida.' using errcode='22023';
 end if;
 -- A mesma trava da operação financeira serializa tentativas da mesma comanda.
 select * into target from public.service_orders where id=p_order_id for update;
 if not found then raise exception 'Comanda indisponível.' using errcode='42501';end if;
 -- Revalidar autorização até para resposta já registrada: não retornar recibos após revogação.
 if (private.has_org_role(target.org_id,array['manager','receptionist']) and not private.has_staff_branch_scope(target.org_id,target.branch_id))
  or not coalesce(private.has_org_role(target.org_id,array['owner','admin','manager','receptionist']) or private.professional_app_scope(target.org_id)='all',false) then
  raise exception 'Sem permissão para receber pagamento nesta unidade.' using errcode='42501';
 end if;
 select * into prior from private.service_order_payment_requests r where r.org_id=target.org_id and r.order_id=target.id and r.actor_id=actor and r.request_id=p_request_id;
 if found then
  if prior.amount<>p_amount or prior.payment_method<>p_payment_method then
   raise exception 'Identificador já utilizado com outros dados. Confira o pagamento antes de continuar.' using errcode='22023';
  end if;
  -- Retorna somente o resultado histórico; o cliente deve atualizar a comanda.
  return prior.result || jsonb_build_object('replayed',true);
 end if;
 response:=private.register_service_order_payment(p_order_id,p_amount,p_payment_method);
 insert into private.service_order_payment_requests(org_id,order_id,actor_id,request_id,amount,payment_method,result)
 values(target.org_id,target.id,actor,p_request_id,p_amount,p_payment_method,response);
 return response||jsonb_build_object('replayed',false);
end $$;
create function public.register_service_order_payment_once(p_order_id uuid,p_amount numeric,p_payment_method text,p_request_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.register_service_order_payment_once($1,$2,$3,$4)
$$;
revoke all on function private.register_service_order_payment_once(uuid,numeric,text,uuid),public.register_service_order_payment_once(uuid,numeric,text,uuid) from public,anon,authenticated;
grant execute on function private.register_service_order_payment_once(uuid,numeric,text,uuid),public.register_service_order_payment_once(uuid,numeric,text,uuid) to authenticated;

-- Contratos profissionais com unidade explícita; versões legadas preservadas.
-- Não confia na seleção do navegador: valida profissional, organização, unidade e vínculo ativos.
create function private.professional_selected_branch(target_org uuid,target_unit uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select b.id from public.professionals p
 join public.branches b on b.org_id=p.org_id and b.id=target_unit and b.active
 where p.org_id=target_org and p.id=private.current_professional_id(target_org)
 and auth.uid() is not null and
 (p.branch_id=b.id or (p.branch_id is null and (b.is_main or b.id=any(p.additional_branch_ids))))
$$;
revoke all on function private.professional_selected_branch(uuid,uuid) from public,anon,authenticated;

create function private.create_professional_unit_appointment_at_branch(target_org uuid,target_unit uuid,target_customer uuid,target_service uuid,local_start timestamp without time zone) returns jsonb language plpgsql security definer set search_path='' AS $function$
declare
 professional uuid := private.current_professional_id(target_org);
 unit uuid := private.professional_selected_branch(target_org,target_unit);
 customer public.customers%rowtype;
 service public.services%rowtype;
 salon_timezone text;
 starts timestamptz;
 new_id uuid;
begin
 if auth.uid() is null or professional is null or unit is null then
  raise exception 'Unidade não autorizada.' using errcode='42501';
 end if;
 select * into customer from public.customers c where c.org_id=target_org and c.id=target_customer and c.branch_id=unit and c.active;
 if not found then raise exception 'Cliente indisponível nesta unidade.' using errcode='42501'; end if;
 select s.* into service from public.services s join public.professional_services link on link.org_id=s.org_id and link.service_id=s.id
 where s.org_id=target_org and s.id=target_service and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit) and link.professional_id=professional;
 if not found or service.duration_minutes<=0 then raise exception 'Serviço indisponível.' using errcode='23514'; end if;
 select o.timezone into salon_timezone from public.organizations o where o.id=target_org;
 starts := local_start at time zone salon_timezone;
 if starts is null or not isfinite(starts) or starts<=now() or (starts at time zone salon_timezone) is distinct from local_start then
  raise exception 'Informe um horário futuro válido.' using errcode='22023';
 end if;
 insert into public.appointments(org_id,branch_id,customer_id,professional_id,service_id,customer_name,customer_phone,service_name,professional_name,starts_at,ends_at,price,booking_source,created_by)
 select target_org,unit,customer.id,professional,service.id,customer.name,customer.phone,service.name,p.name,starts,starts+make_interval(mins=>service.duration_minutes),service.price,'professional',auth.uid()
 from public.professionals p where p.org_id=target_org and p.id=professional returning id into new_id;
 return jsonb_build_object('id',new_id,'starts_at',starts);
end $function$;
create function public.create_professional_unit_appointment_at_branch(target_org uuid,target_unit uuid,target_customer uuid,target_service uuid,local_start timestamp without time zone) returns jsonb language sql security invoker set search_path='' as $$ select private.create_professional_unit_appointment_at_branch($1,$2,$3,$4,$5) $$;
revoke all on function private.create_professional_unit_appointment_at_branch(uuid,uuid,uuid,uuid,timestamp without time zone), public.create_professional_unit_appointment_at_branch(uuid,uuid,uuid,uuid,timestamp without time zone) from public,anon,authenticated;
grant execute on function private.create_professional_unit_appointment_at_branch(uuid,uuid,uuid,uuid,timestamp without time zone),public.create_professional_unit_appointment_at_branch(uuid,uuid,uuid,uuid,timestamp without time zone) to authenticated;

create function private.list_professional_unit_customers_at_branch(target_org uuid,target_unit uuid,page_offset integer) returns table(id uuid,name text,phone text,branch_id uuid) language plpgsql stable security definer set search_path='' AS $function$
declare unit uuid := private.professional_selected_branch(target_org,target_unit);
begin
 if unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if page_offset is null or page_offset<0 then raise exception 'Página inválida.' using errcode='22023'; end if;
 return query select c.id,c.name,c.phone,c.branch_id from public.customers c
 where c.org_id=target_org and c.branch_id=unit and c.active
 order by c.name,c.id limit 200 offset page_offset;
end $function$;
create function public.list_professional_unit_customers_at_branch(target_org uuid,target_unit uuid,page_offset integer) returns table(id uuid,name text,phone text,branch_id uuid) language sql stable security invoker set search_path='' as $$ select * from private.list_professional_unit_customers_at_branch($1,$2,$3) $$;
revoke all on function private.list_professional_unit_customers_at_branch(uuid,uuid,integer), public.list_professional_unit_customers_at_branch(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function private.list_professional_unit_customers_at_branch(uuid,uuid,integer),public.list_professional_unit_customers_at_branch(uuid,uuid,integer) to authenticated;

create function private.list_professional_unit_services_at_branch(target_org uuid,target_unit uuid,page_offset integer) returns table(id uuid,name text,category text,duration_minutes integer,price numeric,linked boolean,editable boolean) language plpgsql stable security definer set search_path='' AS $function$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_selected_branch(target_org,target_unit);
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if page_offset is null or page_offset<0 then raise exception 'Página inválida.' using errcode='22023'; end if;
 return query select s.id,s.name,s.category,s.duration_minutes,s.price,
 exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=s.id and l.professional_id=prof),
 (s.branch_id=unit and exists(select 1 from private.professional_service_authors a where a.org_id=target_org and a.service_id=s.id and a.professional_id=prof)
 and not exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=s.id and l.professional_id<>prof)) is true
 from public.services s where s.org_id=target_org and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit)
 order by s.name,s.id limit 200 offset page_offset;
end $function$;
create function public.list_professional_unit_services_at_branch(target_org uuid,target_unit uuid,page_offset integer) returns table(id uuid,name text,category text,duration_minutes integer,price numeric,linked boolean,editable boolean) language sql stable security invoker set search_path='' as $$ select * from private.list_professional_unit_services_at_branch($1,$2,$3) $$;
revoke all on function private.list_professional_unit_services_at_branch(uuid,uuid,integer), public.list_professional_unit_services_at_branch(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function private.list_professional_unit_services_at_branch(uuid,uuid,integer),public.list_professional_unit_services_at_branch(uuid,uuid,integer) to authenticated;

create function private.professional_attendance_action_at_branch(target_org uuid,target_unit uuid,target_appointment uuid,operation text) returns jsonb language plpgsql security definer set search_path='' AS $function$
declare
 prof uuid:=private.current_professional_id(target_org);
 unit uuid:=private.professional_selected_branch(target_org,target_unit);
 a public.appointments%rowtype;
 o public.service_orders%rowtype;
 opened jsonb;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 select * into a from public.appointments x where x.org_id=target_org and x.id=target_appointment and x.professional_id=prof and x.branch_id=unit for update;
 if not found then raise exception 'Atendimento não autorizado.' using errcode='42501'; end if;
 if a.appointment_group_id is not null then raise exception 'Atendimento agrupado: consulte a recepção.' using errcode='23514'; end if;
 if operation is null or operation not in ('start','finish') then raise exception 'Operação inválida.' using errcode='22023'; end if;
 if a.service_order_id is not null then
  select * into o from public.service_orders x where x.org_id=target_org and x.id=a.service_order_id and x.branch_id=unit and x.assigned_professional_id=prof and x.appointment_id=a.id and x.customer_id is not distinct from a.customer_id for update;
  if not found then raise exception 'Comanda compartilhada ou indisponível.' using errcode='42501'; end if;
  if exists(select 1 from public.appointments x where x.org_id=target_org and x.service_order_id=o.id and x.id<>a.id)
   or exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.professional_id is distinct from prof) then
    raise exception 'Comanda compartilhada: consulte a recepção.' using errcode='23514';
  end if;
  -- Repetição do pedido não recria comanda ou item.
  if operation='start' and a.status='in_progress' and o.status='in_progress' then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
  if operation='finish' and a.status='completed' and o.status in ('awaiting_payment','partially_paid','closed') then
   return jsonb_build_object('id',a.id,'status',a.status,'order_id',o.id,'order_status',o.status);
  end if;
 end if;
 if operation='start' then
  if a.status not in ('scheduled','confirmed','arrived') or a.service_order_id is not null or a.service_id is null or a.customer_id is null then raise exception 'Agendamento indisponível para início.' using errcode='23514'; end if;
  -- O trigger legado usa preço atual; divergência requer revisão para não cobrar diferente do agendado.
  if not exists(select 1 from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof where s.org_id=target_org and s.id=a.service_id and s.active and s.archived_at is null and (s.branch_id=unit or s.branch_id is null) and s.price=a.price) then raise exception 'Confira o serviço e o preço com a recepção.' using errcode='23514'; end if;
  if exists(select 1 from public.service_order_items i where i.org_id=target_org and i.source_appointment_id=a.id) then raise exception 'Já existe lançamento para este atendimento.' using errcode='23514'; end if;
  opened:=private.start_appointment_service_order(a.id,null,false);
  return jsonb_build_object('id',a.id,'status','in_progress','order_id',opened->>'order_id','order_status',opened->>'status');
 end if;
 if a.status<>'in_progress' or o.id is null or o.status not in ('open','in_progress') then raise exception 'Atendimento indisponível para conclusão.' using errcode='23514'; end if;
 if exists(select 1 from public.service_order_payments p where p.org_id=target_org and p.order_id=o.id) then raise exception 'Comanda com movimentação: consulte o Caixa.' using errcode='23514'; end if;
 if not exists(select 1 from public.service_order_items i where i.org_id=target_org and i.order_id=o.id and i.source_appointment_id=a.id and i.professional_id=prof) then raise exception 'Serviço do atendimento não encontrado.' using errcode='23514'; end if;
 update public.service_orders set status='awaiting_payment',updated_at=now() where org_id=target_org and id=o.id;
 update public.appointments set status='completed',updated_at=now() where org_id=target_org and id=a.id;
 return jsonb_build_object('id',a.id,'status','completed','order_id',o.id,'order_status','awaiting_payment');
end $function$;
create function public.professional_attendance_action_at_branch(target_org uuid,target_unit uuid,target_appointment uuid,operation text) returns jsonb language sql security invoker set search_path='' as $$ select private.professional_attendance_action_at_branch($1,$2,$3,$4) $$;
revoke all on function private.professional_attendance_action_at_branch(uuid,uuid,uuid,text), public.professional_attendance_action_at_branch(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.professional_attendance_action_at_branch(uuid,uuid,uuid,text),public.professional_attendance_action_at_branch(uuid,uuid,uuid,text) to authenticated;

create function private.save_professional_unit_customer_at_branch(target_org uuid,target_unit uuid,target_customer uuid,customer_name text,customer_phone text) returns jsonb language plpgsql security definer set search_path='' AS $function$
declare
 unit uuid := private.professional_selected_branch(target_org,target_unit);
 clean_name text := btrim(coalesce(customer_name,''));
 clean_phone text := regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g');
 saved public.customers%rowtype;
begin
 if unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if char_length(clean_name) not between 2 and 120 or clean_phone !~ '^[0-9]{10,11}$' then
  raise exception 'Nome ou telefone inválido.' using errcode='22023';
 end if;
 -- Serializa cadastros deste contrato por organização e telefone.
 perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||clean_phone,0));
 if exists(select 1 from public.customers c where c.org_id=target_org
  and (target_customer is null or c.id<>target_customer)
  and regexp_replace(coalesce(c.phone,''),'[^0-9]','','g') in (clean_phone,'55'||clean_phone)) then
  raise exception 'Já existe um cadastro com este telefone. Consulte o salão.' using errcode='23505';
 end if;
 if target_customer is null then
  insert into public.customers(org_id,branch_id,name,phone)
  values(target_org,unit,clean_name,clean_phone) returning * into saved;
 else
  update public.customers c set name=clean_name,phone=clean_phone
  where c.org_id=target_org and c.branch_id=unit and c.id=target_customer and c.active
  returning * into saved;
 end if;
 if saved.id is null then raise exception 'Cliente não autorizado.' using errcode='42501'; end if;
 return jsonb_build_object('id',saved.id,'name',saved.name,'phone',saved.phone,'branch_id',saved.branch_id);
end $function$;
create function public.save_professional_unit_customer_at_branch(target_org uuid,target_unit uuid,target_customer uuid,customer_name text,customer_phone text) returns jsonb language sql security invoker set search_path='' as $$ select private.save_professional_unit_customer_at_branch($1,$2,$3,$4,$5) $$;
revoke all on function private.save_professional_unit_customer_at_branch(uuid,uuid,uuid,text,text), public.save_professional_unit_customer_at_branch(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function private.save_professional_unit_customer_at_branch(uuid,uuid,uuid,text,text),public.save_professional_unit_customer_at_branch(uuid,uuid,uuid,text,text) to authenticated;

create function private.save_professional_unit_service_at_branch(target_org uuid,target_unit uuid,target_service uuid,service_name text,service_category text,service_minutes integer,service_price numeric) returns uuid language plpgsql security definer set search_path='' AS $function$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_selected_branch(target_org,target_unit);
 clean_name text:=btrim(coalesce(service_name,'')); clean_category text:=btrim(coalesce(service_category,'')); saved uuid;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 if char_length(clean_name) not between 2 and 120 or char_length(clean_category)>100 or service_minutes is null or service_minutes not between 1 and 1440 or service_price is null or service_price::text in ('NaN','Infinity','-Infinity') or service_price<0 or service_price>999999.99 or round(service_price,2)<>service_price then raise exception 'Dados do serviço inválidos.' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||lower(clean_name),0));
 if exists(select 1 from public.services s where s.org_id=target_org and (s.branch_id is null or s.branch_id=unit) and s.active and lower(btrim(s.name))=lower(clean_name) and (target_service is null or s.id<>target_service)) then raise exception 'Serviço já cadastrado.' using errcode='23505'; end if;
 if target_service is null then
  insert into public.services(org_id,branch_id,name,category,duration_minutes,price) values(target_org,unit,clean_name,nullif(clean_category,''),service_minutes,service_price) returning id into saved;
  insert into private.professional_service_authors values(target_org,saved,prof);
  insert into public.professional_services(org_id,professional_id,service_id) values(target_org,prof,saved);
 else
  perform 1 from public.services s where s.org_id=target_org and s.id=target_service and s.branch_id=unit and s.active and s.archived_at is null for update;
  if not found or not exists(select 1 from private.professional_service_authors a where a.org_id=target_org and a.service_id=target_service and a.professional_id=prof)
   or exists(select 1 from public.professional_services l where l.org_id=target_org and l.service_id=target_service and l.professional_id<>prof) then raise exception 'Edição não autorizada.' using errcode='42501'; end if;
  update public.services s set name=clean_name,category=nullif(clean_category,''),duration_minutes=service_minutes,price=service_price where s.org_id=target_org and s.id=target_service returning id into saved;
 end if;
 return saved;
end $function$;
create function public.save_professional_unit_service_at_branch(target_org uuid,target_unit uuid,target_service uuid,service_name text,service_category text,service_minutes integer,service_price numeric) returns uuid language sql security invoker set search_path='' as $$ select private.save_professional_unit_service_at_branch($1,$2,$3,$4,$5,$6,$7) $$;
revoke all on function private.save_professional_unit_service_at_branch(uuid,uuid,uuid,text,text,integer,numeric), public.save_professional_unit_service_at_branch(uuid,uuid,uuid,text,text,integer,numeric) from public,anon,authenticated;
grant execute on function private.save_professional_unit_service_at_branch(uuid,uuid,uuid,text,text,integer,numeric),public.save_professional_unit_service_at_branch(uuid,uuid,uuid,text,text,integer,numeric) to authenticated;

create function private.set_professional_unit_service_link_at_branch(target_org uuid,target_unit uuid,target_service uuid,link_enabled boolean) returns boolean language plpgsql security definer set search_path='' AS $function$
declare prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_selected_branch(target_org,target_unit);
begin
 if auth.uid() is null or prof is null or unit is null or link_enabled is null then raise exception 'Unidade não autorizada.' using errcode='42501'; end if;
 perform 1 from public.services s where s.org_id=target_org and s.id=target_service and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit) for update;
 if not found then raise exception 'Serviço não autorizado.' using errcode='42501'; end if;
 if link_enabled then
  insert into public.professional_services(org_id,professional_id,service_id) values(target_org,prof,target_service) on conflict do nothing;
 else
  if exists(select 1 from public.appointments a where a.org_id=target_org and a.professional_id=prof and a.service_id=target_service and a.ends_at>now() and a.status not in ('cancelled','completed','no_show')) then raise exception 'Há agendamentos ativos para este serviço.' using errcode='23514'; end if;
  delete from public.professional_services l where l.org_id=target_org and l.professional_id=prof and l.service_id=target_service;
 end if;
 return link_enabled;
end $function$;
create function public.set_professional_unit_service_link_at_branch(target_org uuid,target_unit uuid,target_service uuid,link_enabled boolean) returns boolean language sql security invoker set search_path='' as $$ select private.set_professional_unit_service_link_at_branch($1,$2,$3,$4) $$;
revoke all on function private.set_professional_unit_service_link_at_branch(uuid,uuid,uuid,boolean), public.set_professional_unit_service_link_at_branch(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function private.set_professional_unit_service_link_at_branch(uuid,uuid,uuid,boolean),public.set_professional_unit_service_link_at_branch(uuid,uuid,uuid,boolean) to authenticated;

-- Edição do próprio expediente: autoridade explícita e trava compartilhada com agendamento.
create function private.save_own_professional_working_hours(target_org uuid,target_entry uuid,target_weekday integer,target_start time,target_end time,remove_entry boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare prof uuid:=private.current_professional_id(target_org); saved uuid; previous_day integer; tz text;
begin
 if auth.uid() is null or prof is null then raise exception 'Expediente não autorizado.' using errcode='42501'; end if;
 if remove_entry is null then raise exception 'Operação inválida.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(target_org::text||':'||prof::text,0));
 if target_entry is not null then
  select h.weekday into previous_day from public.professional_working_hours h where h.id=target_entry and h.org_id=target_org and h.professional_id=prof for update;
  if not found then raise exception 'Horário não autorizado.' using errcode='42501';end if;
 end if;
 if remove_entry then
  if target_entry is null then raise exception 'Horário inválido.' using errcode='22023';end if;
  delete from public.professional_working_hours where id=target_entry and org_id=target_org and professional_id=prof returning id into saved;
 else
  if target_weekday is null or target_weekday not between 0 and 6 or target_start is null or target_end is null or target_start>=target_end then raise exception 'Informe um intervalo válido.' using errcode='22023';end if;
  if exists(select 1 from public.professional_working_hours h where h.org_id=target_org and h.professional_id=prof and h.weekday=target_weekday and h.active and h.id is distinct from target_entry and h.starts_at<target_end and h.ends_at>target_start) then raise exception 'Expediente sobreposto.' using errcode='23P01';end if;
  if target_entry is null then
   insert into public.professional_working_hours(org_id,professional_id,weekday,starts_at,ends_at,active) values(target_org,prof,target_weekday,target_start,target_end,true) returning id into saved;
  else
   update public.professional_working_hours set weekday=target_weekday,starts_at=target_start,ends_at=target_end,active=true,updated_at=now() where id=target_entry and org_id=target_org and professional_id=prof returning id into saved;
  end if;
 end if;
 select timezone into tz from public.organizations where id=target_org;
 if exists(select 1 from public.appointments a where a.org_id=target_org and a.professional_id=prof and a.starts_at>=now() and a.status not in ('cancelled','no_show','completed')
 and extract(dow from a.starts_at at time zone tz)::integer in (previous_day,target_weekday)
 and not exists(select 1 from public.professional_working_hours h where h.org_id=target_org and h.professional_id=prof and h.active and h.weekday=extract(dow from a.starts_at at time zone tz)::integer and h.starts_at<=(a.starts_at at time zone tz)::time and h.ends_at>=(a.ends_at at time zone tz)::time)) then
  raise exception 'A mudança deixaria um atendimento futuro fora do expediente.' using errcode='23514';
 end if;
 return saved;
end $$;
create function public.save_own_professional_working_hours(target_org uuid,target_entry uuid,target_weekday integer,target_start time,target_end time,remove_entry boolean)
returns uuid language sql security invoker set search_path='' as $$select private.save_own_professional_working_hours($1,$2,$3,$4,$5,$6)$$;
revoke all on function private.save_own_professional_working_hours(uuid,uuid,integer,time,time,boolean), public.save_own_professional_working_hours(uuid,uuid,integer,time,time,boolean) from public,anon,authenticated;
grant execute on function private.save_own_professional_working_hours(uuid,uuid,integer,time,time,boolean),public.save_own_professional_working_hours(uuid,uuid,integer,time,time,boolean) to authenticated;

-- Disponibilidade privada do profissional: somente horários livres, sem revelar clientes ou reservas.
create function private.list_own_professional_booking_slots(target_org uuid,target_unit uuid,target_service uuid,target_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 prof uuid:=private.current_professional_id(target_org); unit uuid:=private.professional_selected_branch(target_org,target_unit);
 duration integer; tz text; weekday_num integer; slots jsonb; local_today date;
begin
 if auth.uid() is null or prof is null or unit is null then raise exception 'Unidade não autorizada.' using errcode='42501';end if;
 select timezone into tz from public.organizations where id=target_org;
 local_today:=(now() at time zone tz)::date;
 if target_day is null or not isfinite(target_day) or target_day<local_today or target_day>local_today+366 then return jsonb_build_object('reason','invalid_day','slots','[]'::jsonb);end if;
 select s.duration_minutes into duration from public.services s join public.professional_services l on l.org_id=s.org_id and l.service_id=s.id and l.professional_id=prof
 where s.org_id=target_org and s.id=target_service and s.active and s.archived_at is null and (s.branch_id is null or s.branch_id=unit);
 if not found or duration is null or duration<=0 or duration>1440 then raise exception 'Serviço indisponível.' using errcode='23514';end if;
 weekday_num:=extract(dow from target_day)::integer;
 if not exists(select 1 from public.branch_business_hours h where h.org_id=target_org and h.branch_id=unit and h.weekday=weekday_num and h.active) then return jsonb_build_object('reason','branch_closed','slots','[]'::jsonb);end if;
 if not exists(select 1 from public.professional_working_hours h where h.org_id=target_org and h.professional_id=prof and h.weekday=weekday_num and h.active) then return jsonb_build_object('reason','professional_closed','slots','[]'::jsonb);end if;
 with candidates as (
 select distinct t.local_start,(t.local_start at time zone tz) as starts
 from public.branch_business_hours bh join public.professional_working_hours ph on ph.org_id=bh.org_id and ph.professional_id=prof and ph.weekday=bh.weekday and ph.active
 cross join lateral generate_series(target_day+greatest(bh.opens_at,ph.starts_at),target_day+least(bh.closes_at,ph.ends_at)-make_interval(mins=>duration),interval '5 minutes') t(local_start)
 where bh.org_id=target_org and bh.branch_id=unit and bh.weekday=weekday_num and bh.active
 ), available as (
 select c.local_start from candidates c where c.starts>now()
 and (c.starts at time zone tz)=c.local_start
 and ((c.starts+make_interval(mins=>duration)) at time zone tz)=c.local_start+make_interval(mins=>duration)
 and not exists(select 1 from public.appointments a where a.org_id=target_org and a.professional_id=prof and a.status not in ('cancelled','no_show') and c.starts<a.ends_at and c.starts+make_interval(mins=>duration)>a.starts_at)
 and not exists(select 1 from public.appointment_blocks b where b.org_id=target_org and (b.professional_id is null or b.professional_id=prof) and (b.branch_id is null or b.branch_id=unit) and c.starts<b.ends_at and c.starts+make_interval(mins=>duration)>b.starts_at)
 and not exists(select 1 from public.branch_closures b where b.org_id=target_org and b.branch_id=unit and c.starts<b.ends_at and c.starts+make_interval(mins=>duration)>b.starts_at)
 and not exists(select 1 from public.professional_time_off b where b.org_id=target_org and b.professional_id=prof and c.starts<b.ends_at and c.starts+make_interval(mins=>duration)>b.starts_at)
 and not exists(select 1 from public.appointment_holds b where b.org_id=target_org and b.professional_id=prof and b.status='active' and b.expires_at>now() and c.starts<b.ends_at and c.starts+make_interval(mins=>duration)>b.starts_at)
 )
 select coalesce(jsonb_agg(to_char(local_start,'HH24:MI') order by local_start),'[]'::jsonb) into slots from available;
 return jsonb_build_object('reason',case when jsonb_array_length(slots)=0 then 'no_slots' else 'available' end,'slots',slots);
end $$;
create function public.list_own_professional_booking_slots(target_org uuid,target_unit uuid,target_service uuid,target_day date)
returns jsonb language sql stable security invoker set search_path='' as $$select private.list_own_professional_booking_slots($1,$2,$3,$4)$$;
revoke all on function private.list_own_professional_booking_slots(uuid,uuid,uuid,date),public.list_own_professional_booking_slots(uuid,uuid,uuid,date) from public,anon,authenticated;
grant execute on function private.list_own_professional_booking_slots(uuid,uuid,uuid,date),public.list_own_professional_booking_slots(uuid,uuid,uuid,date) to authenticated;

-- Defesa em profundidade: visitantes consultam somente as RPCs públicas de vitrine.
-- Não altera grants de authenticated/service_role, RLS ou execução das RPCs.
do $migration$
declare t record;
begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and (has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger'))
 loop
  execute format('revoke all privileges on table public.%I from anon',t.relname);
 end loop;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate,references,trigger')) then raise exception 'Ainda existem grants herdados para anon; revisar antes de publicar.';end if;
end $migration$;

-- Restringe leitura financeira do gerente à origem comprovada do recebimento.
create function private.manager_can_read_commission(p_org uuid,p_commission uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.has_org_role(p_org,array['manager']) and exists(
 select 1 from public.commissions c
 join public.service_order_payments p on p.org_id=c.org_id and p.id=c.service_order_payment_id
 join public.service_order_items i on i.org_id=c.org_id and i.id=c.service_order_item_id and i.order_id=p.order_id and i.professional_id=c.professional_id
 where c.org_id=p_org and c.id=p_commission and p.branch_id is not null and private.has_staff_branch_scope(p_org,p.branch_id))
$$;
create function private.manager_can_read_payout(p_org uuid,p_payout uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.has_org_role(p_org,array['manager']) and exists(
 select 1 from public.commission_payouts p where p.org_id=p_org and p.id=p_payout and p.branch_id is not null and private.has_staff_branch_scope(p_org,p.branch_id)
 and exists(select 1 from public.commission_payout_items i where i.org_id=p_org and i.payout_id=p.id)
 and not exists(select 1 from public.commission_payout_items i where i.org_id=p_org and i.payout_id=p.id and not private.manager_can_read_commission(p_org,i.commission_id)))
$$;
revoke all on function private.manager_can_read_commission(uuid,uuid),private.manager_can_read_payout(uuid,uuid) from public,anon,authenticated;
grant execute on function private.manager_can_read_commission(uuid,uuid),private.manager_can_read_payout(uuid,uuid) to authenticated;
create policy commissions_manager_branch_read on public.commissions as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or private.manager_can_read_commission(org_id,id));
create policy commission_payouts_manager_branch_read on public.commission_payouts as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or private.manager_can_read_payout(org_id,id));
create policy commission_payout_items_manager_branch_read on public.commission_payout_items as restrictive for select to authenticated using (
 not private.has_org_role(org_id,array['manager']) or private.has_org_role(org_id,array['owner','admin','finance']) or (private.manager_can_read_payout(org_id,payout_id) and private.manager_can_read_commission(org_id,commission_id)));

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
