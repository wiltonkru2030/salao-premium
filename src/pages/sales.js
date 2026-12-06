/**
 * Módulo Vendas — SALÃO PREMIUM.
 * Consulta vendas e itens persistidos no Supabase, sempre limitados à organização ativa.
 * O schema atual concede SELECT aos perfis financeiros; não há política de INSERT/UPDATE
 * para estas tabelas. Por segurança, esta tela é somente leitura e não simula novos lançamentos.
 */
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc, metric } from "../utils.js";
import { reportError } from "../utils/errors.js";
import {currentFinancialMonth,financialMonthBounds,downloadFinanceCsv} from "../modules/finance/finance-period.js";
import {sumFinanceAmounts} from "../modules/finance/finance-pagination.js";
import { fetchSalesWorkspace } from "../modules/sales/sales.service.js";

const money = value => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = value => value ? new Date(value).toLocaleString("pt-BR") : "—";
const paymentLabels = { multiple:"Múltiplas formas", pix: "PIX", cash: "Dinheiro", credit_card: "Cartão de crédito", debit_card: "Cartão de débito", transfer: "Transferência", voucher: "Voucher", other: "Outro" };
const statusLabels = { open: "Em aberto", paid: "Paga", cancelled: "Cancelada", refunded: "Estornada" };

/** Renderiza a estrutura da página Vendas com estado inicial de carregamento. */
export function salesPage() {
  return head("Vendas", "Consulte as vendas registradas para sua organização.") +
    '<div id="sales-manager"><div class="empty-state">Carregando vendas…</div></div>';
}

/** Consulta cabeçalhos, clientes e itens de venda sem realizar mutações financeiras. */
export async function loadSalesPage() {
  const host = document.querySelector("#sales-manager");
  const orgId = state.organization?.id;
  if (!host || !orgId) return;
  const userId = state.user?.id;
  const branchId = state.branch?.id || null,allUnits=state.branch?.isAll===true,role=state.membership?.role;
  const period=host.dataset.period||currentFinancialMonth();host.dataset.period=period;
  delete host._salesExport;
  host.textContent="Carregando vendas…";
  const request = String(Number(host.dataset.request || 0) + 1);
  host.dataset.request = request;
  // Descarta respostas de consultas anteriores após troca de rota, usuário ou filial.
  const isCurrent = () => host.isConnected && state.page === 'Vendas' &&
    state.organization?.id === orgId && state.user?.id === userId &&
    (state.branch?.id || null) === branchId && (state.branch?.isAll===true)===allUnits&&state.membership?.role===role&&host.dataset.period===period&&host.dataset.request === request;

  let rows,customers,itemsBySale;
  try {
    if(!branchId&&!allUnits)throw new Error("Selecione uma unidade ativa.");
    const {startIso,endIso}=financialMonthBounds(period);
    ({sales:rows,customers,itemsBySale}=await fetchSalesWorkspace({client:supabase,orgId,branchId,startIso,endIso}));
  } catch(error) {
    if (!isCurrent()) return;
    reportError(error,{context:"Vendas > carregar histórico"});
    host.innerHTML='<div class="empty-state"><b>Não foi possível carregar as vendas.</b><small>Verifique sua conexão e suas permissões. Tente novamente.</small></div>';
    return;
  }

  if (!host.isConnected || state.organization?.id !== orgId) return;
  try {
    if (!isCurrent()) return;
    const totalSales = rows.length;
    const gross = sumFinanceAmounts(rows,row=>row.status==="paid","total");
    const completed = rows.filter(row => row.status === "paid").length;
    const cards = rows.map(row => {
      const items = itemsBySale.get(row.id) || [];
      const customer = row.customer_id ? customers.get(row.customer_id) || "Cliente não localizado" : "Consumidor não identificado";
      const detail = items.length ? items.map(item =>
        '<li><span>' + esc(item.description) + ' × ' + esc(item.quantity) + '</span><b>' + money(item.total) + '</b></li>'
      ).join("") : '<li>Esta venda não possui itens detalhados.</li>';
      return '<article class="record-card sales-record">' +
        '<span class="record-main"><b>Venda #' + esc(row.sale_number) + ' · ' + esc(customer) + '</b>' +
        '<small>' + dateTime(row.sold_at) + ' · ' + esc(paymentLabels[row.payment_method] || "Pagamento não informado") + '</small>' +
        '<small>' + items.length + ' item(ns) · Desconto: ' + money(row.discount) + '</small></span>' +
        '<span class="record-trailing"><b>' + money(row.total) + '</b><small>' + esc(statusLabels[row.status] || row.status || "Sem status") + '</small>' +
        '<button class="btn secondary" type="button" data-sale-detail="' + esc(row.id) + '" aria-expanded="false">Ver itens</button></span>' +
        '<ul class="sales-items" data-sale-items="' + esc(row.id) + '" hidden>' + detail + '</ul></article>';
    }).join("");

    const scope=allUnits?"Todas as unidades autorizadas":state.branch?.name||"Unidade selecionada";
    host.innerHTML =
      '<div class="list-toolbar"><label>Período <input id="sales-month" class="field" type="month" value="'+esc(period)+'"></label><span class="result-count">'+esc(scope)+'</span><button type="button" class="btn secondary" data-export-sales>Exportar vendas CSV</button></div><div class="metrics">' +
      metric("Vendas no histórico", String(totalSales), "registros consultados", "período selecionado") +
      metric("Vendas pagas", String(completed), "status pago", "sem contar vendas canceladas") +
      metric("Total de vendas pagas", money(gross), "vendas com status pago", "não representa saldo de caixa") +
      '</div>' +
      '<div class="list-toolbar"><label class="search-box"><span>⌕</span><input id="sales-search" type="search" placeholder="Buscar por venda ou cliente…"></label>' +
      '<span class="result-count">Vendas do período</span></div>' +
      '<div class="record-list" id="sales-list">' + (cards || '<div class="empty-state"><b>Nenhuma venda encontrada</b><small>As vendas registradas aparecerão aqui.</small></div>') + '</div>' +
      '<p class="demo-note">Consulta somente leitura. O total de vendas pagas não representa necessariamente recebimentos confirmados; confira o Caixa para entradas e estornos.</p>';

    host._salesExport={current:isCurrent,period,rows:[["Período",period],["Unidade",scope],["Venda","Data","Cliente","Situação","Pagamento","Total (R$)"],...rows.map(row=>[String(row.sale_number),dateTime(row.sold_at),customers.get(row.customer_id)||"Cliente não informado",statusLabels[row.status]||row.status,paymentLabels[row.payment_method]||"Não informado",Number(row.total)])]};
    if (host.dataset.bound !== "true") {
      host.dataset.bound = "true";
      host.addEventListener("change",event=>{if(event.target.matches("#sales-month")&&event.target.value){host.dataset.period=event.target.value;loadSalesPage();}});
      host.addEventListener("input", event => {
        if (!event.target.matches("#sales-search")) return;
        const normalize=v=>v.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR");
        const term = normalize(event.target.value.trim());
        host.querySelectorAll(".sales-record").forEach(card => {
          card.hidden = !normalize(card.textContent).includes(term);
        });
      });
      host.addEventListener("click", event => {
        if(event.target.closest("[data-export-sales]")){const snapshot=host._salesExport;if(snapshot?.current())downloadFinanceCsv("vendas-"+snapshot.period+".csv",snapshot.rows);return;}
        const button = event.target.closest("[data-sale-detail]");
        if (!button) return;
        const detail = Array.from(host.querySelectorAll('[data-sale-items]'))
          .find(item => item.dataset.saleItems === button.dataset.saleDetail);
        if (!detail) return;
        detail.hidden = !detail.hidden;
        button.setAttribute("aria-expanded", String(!detail.hidden));
        button.textContent = detail.hidden ? "Ver itens" : "Ocultar itens";
      });
    }
  } catch (error) {
    if (!isCurrent()) return;
    reportError(error, { context: "Vendas > consultar histórico" });
    host.innerHTML = '<div class="empty-state"><b>Não foi possível carregar as vendas.</b><small>Verifique sua conexão e suas permissões e tente novamente.</small></div>';
  }
}
