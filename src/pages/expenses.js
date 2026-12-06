/**
 * Módulo de Despesas — SALÃO PREMIUM.
 * Cadastro de compromissos e baixa/cancelamento por RPC transacional.
 * O pagamento no caixa é registrado exclusivamente pela função pay_expense.
 */
import { renderExpensesView } from "../modules/expenses/expenses.view.js";
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc, toast, btn } from "../utils.js";
import { parseBRL } from "../utils/input-masks.js";
import { reportError } from "../utils/errors.js";
import { listExpenses, createExpense, payExpense, cancelExpense } from "../modules/expenses/expenses.service.js";

let modalListenerInstalled = false;
const canManage = () => ["owner", "admin", "manager", "finance"].includes(state.membership?.role);
/**
 * Renderiza a página de despesas e o estado inicial de carregamento.
 * @returns {string} HTML da página com ações condicionadas ao perfil financeiro.
 */
export function expensesPage() {
  return head("Despesas", "Cadastre compromissos, registre pagamentos e acompanhe vencimentos.",
    canManage() ? btn("＋ Nova despesa", "open-expense-modal", "primary") : "") +
    '<div id="expenses-manager"><div class="empty-state">Carregando despesas…</div></div>';
}

/** Consulta despesas do tenant ativo e conecta as operações permitidas ao perfil financeiro. */
export async function loadExpensesPage() {
  const host = document.querySelector("#expenses-manager");
  const orgId = state.organization?.id;
  if (!host || !orgId) return;
  const context=JSON.stringify([orgId,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
  const request=String(Number(host.dataset.request||0)+1);host.dataset.request=request;
  host.dataset.context="";
  const current=()=>host.isConnected&&host.dataset.request===request&&context===JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
  host.textContent="Carregando despesas…";
  try {
    if(!state.branch?.id&&state.branch?.isAll!==true)throw new Error("Selecione uma unidade ativa.");
    const rows = await listExpenses({client:supabase,orgId:state.organization.id,branchId:state.branch?.id||null,limit:500});
    if(!current())return;
    host.innerHTML=renderExpensesView(rows,canManage());
    host.dataset.context=context;
    host._expenseRows=rows;
    if (host.dataset.bound === "true") return;
    const active=()=>host.isConnected&&host.dataset.context===JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
    host.dataset.bound = "true";
    const filter=()=>{const normalize=v=>String(v??"").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR");const q=normalize(host.querySelector("#expense-search")?.value).trim(),status=host.querySelector("#expense-status-filter")?.value||"all";host.querySelectorAll(".expense-record").forEach(row=>row.hidden=!(normalize(row.textContent).includes(q)&&(status==="all"||row.dataset.expenseStatus===status||status==="pending"&&row.dataset.expenseStatus==="overdue")));};
    host.addEventListener("input",e=>{if(e.target.matches("#expense-search"))filter();});host.addEventListener("change",e=>{if(e.target.matches("#expense-status-filter"))filter();});
    if (!modalListenerInstalled) {
      modalListenerInstalled = true;
      document.addEventListener("click", event => {
        const createDialog = document.querySelector("#expense-create-modal");
        const paymentDialog = document.querySelector("#expense-payment-modal");
        if (event.target.closest('[data-action="open-expense-modal"]') && canManage() && createDialog) {
          if (!createDialog.open) createDialog.showModal();
        } else if (event.target.closest("[data-close-expense-modal]") && createDialog) {
          if (createDialog.open) createDialog.close();
        } else if (event.target.closest("[data-close-payment-modal]") && paymentDialog) {
          if (paymentDialog.open) paymentDialog.close();
        } else if (event.target === createDialog && createDialog?.open) {
          createDialog.close();
        } else if (event.target === paymentDialog && paymentDialog?.open) {
          paymentDialog.close();
        }
      });
    }
    host.addEventListener("submit", async event => {
      if (!event.target.matches("#expense-create-form")) return;
      event.preventDefault();
      if (!active()||host.dataset.expenseBusy==="true") return;
      const operation=host.dataset.request,stillCurrent=()=>active()&&host.dataset.request===operation;
      if (!canManage()) { toast("Seu perfil não pode cadastrar despesas."); return; }
      const form = event.target, values = new FormData(form);
      const description = String(values.get("description") || "").trim();
      const amount = parseBRL(values.get("amount"));
      if (!description || !Number.isFinite(amount) || amount <= 0) { toast("Informe a descrição e um valor maior que zero."); return; }
      const submit = form.querySelector('[type="submit"]');
      if(!submit||submit.disabled)return;
      submit.disabled = true;host.dataset.expenseBusy="true";
      try {
        await createExpense({
          client:supabase,orgId:state.organization.id,branchId:state.branch?.id||null,createdBy:state.user?.id||null,
          description,category:values.get("category"),supplier:values.get("supplier"),
          amount,dueDate:values.get("due_date"),notes:values.get("notes")
        });
        if(!stillCurrent())return;
        host.querySelector("#expense-create-modal")?.close();
        toast("Despesa cadastrada.");
        await loadExpensesPage();
      } catch (err) { if(stillCurrent())reportError(err, { context: "Despesas > cadastrar" }); }
      finally { delete host.dataset.expenseBusy;if (submit.isConnected) submit.disabled = false; }
    });
    host.addEventListener("submit", async event => {
      if (!event.target.matches("#expense-payment-form")) return;
      event.preventDefault();
      if (!active()||host.dataset.expenseBusy==="true") return;
      const operation=host.dataset.request,stillCurrent=()=>active()&&host.dataset.request===operation;
      if (!canManage()) { toast("Seu perfil não pode pagar despesas."); return; }
      const form = event.target, values = new FormData(form);
      const button = form.querySelector('[type="submit"]');
      if(!button||button.disabled)return;
      const expense=host._expenseRows?.find(row=>row.id===values.get("expense_id")&&row.status==="pending");
      if(!expense)return;
      if(!window.confirm("Registrar pagamento de "+Number(expense.amount).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+"?"))return;
      button.disabled = true;host.dataset.expenseBusy="true";
      try {
        await payExpense({
          client:supabase,orgId:state.organization.id,expenseId:String(values.get("expense_id")||""),
          paymentMethod:String(values.get("payment_method")||""),useCash:values.get("use_cash")==="on"
        });
        if(!stillCurrent())return;
        host.querySelector("#expense-payment-modal")?.close();
        toast("Pagamento registrado.");
        await loadExpensesPage();
      } catch (err) { if(stillCurrent())reportError(err, { context: "Despesas > pagar" }); }
      finally { delete host.dataset.expenseBusy;if (button.isConnected) button.disabled = false; }
    });
    host.addEventListener("click", async event => {
      const pay = event.target.closest("[data-pay-expense]");
      const cancel = event.target.closest("[data-cancel-expense]");
      if (!pay && !cancel) return;
      if (!active()||host.dataset.expenseBusy==="true") return;
      const operation=host.dataset.request,stillCurrent=()=>active()&&host.dataset.request===operation;
      if (!canManage()) { toast("Seu perfil não pode operar despesas."); return; }
      if (pay) {
        const dialog = host.querySelector("#expense-payment-modal");
        const form = host.querySelector("#expense-payment-form");
        if (!dialog || !form) { toast("Não foi possível abrir o pagamento."); return; }
        if(!host._expenseRows?.some(row=>row.id===pay.dataset.payExpense&&row.status==="pending"))return;
        form.reset();form.elements.expense_id.value = pay.dataset.payExpense;
        dialog.showModal();
        return;
      }
      if(cancel.disabled)return;
      if (!window.confirm("Deseja cancelar esta despesa pendente?")) return;
      if(!host._expenseRows?.some(row=>row.id===cancel.dataset.cancelExpense&&row.status==="pending"))return;
      cancel.disabled = true;host.dataset.expenseBusy="true";
      try {
        await cancelExpense({client:supabase,orgId:state.organization.id,expenseId:cancel.dataset.cancelExpense});
        if(!stillCurrent())return;
        toast("Despesa cancelada.");
        await loadExpensesPage();
      } catch (err) { if(stillCurrent())reportError(err, { context: "Despesas > cancelar" }); }
      finally { delete host.dataset.expenseBusy;if (cancel.isConnected) cancel.disabled = false; }
    });
  } catch (err) {
    if(!current())return;
    reportError(err, { context: "Despesas > carregar lista" });
    host.innerHTML = '<div class="empty-state"><b>Não foi possível carregar as despesas.</b><small>Verifique sua conexão e suas permissões e tente novamente.</small></div>';
  }
}
