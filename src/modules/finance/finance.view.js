/** Apresentação do Financeiro: indicadores e listas, sem consultas ou eventos. */
import {esc,metric} from "../../utils.js";
import {currentFinancialMonth,centsDifference} from "./finance-period.js";
import {sumFinanceAmounts} from "./finance-pagination.js";
const money = value => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateLabel = value => value ? new Date(String(value).length===10?value+"T12:00:00":value).toLocaleDateString("pt-BR") : "—";
const movementLabel = value => ({ income: "Entrada", expense: "Saída", refund: "Estorno", reversal: "Reversão" })[value] || value || "Movimentação";
const expenseStatus = value => ({ pending: "Pendente", paid: "Paga", cancelled: "Cancelada" })[value] || value || "Sem status";


/** Renderiza o resumo mensal e as despesas sem duplicar saídas efetivas. */
export function renderFinanceWorkspace({movements,expenses,monthStart,nextMonth,period=currentFinancialMonth(monthStart),scope="Todas as unidades autorizadas"}){
    const sum=sumFinanceAmounts;
    const incoming = sum(movements, row => row.movement_type === "income");
    const outgoing = sum(movements, row => row.movement_type === "expense");
    const paidExpenses = sum(expenses, row => row.status === "paid" && row.paid_at && new Date(row.paid_at) >= monthStart && new Date(row.paid_at) < nextMonth);
    const pendingExpenses = sum(expenses, row => row.status === "pending");
    const receipts=sum(movements,row=>row.movement_type==="income"&&row.category==="service_order");
    const refunds=sum(movements,row=>row.movement_type==="expense"&&row.category==="service_order_refund");
    const daily=Array.from({length:new Date(nextMonth.getFullYear(),nextMonth.getMonth(),0).getDate()},(_,i)=>({day:i+1,in:0,out:0}));
    for(const row of movements){const day=daily[new Date(row.created_at).getDate()-1];if(day&&["income","expense"].includes(row.movement_type))day[row.movement_type==="income"?"in":"out"]+=Math.round(Number(row.amount)*100);}
    const max=Math.max(1,...daily.flatMap(d=>[d.in,d.out]));
    const chart=daily.filter(d=>d.in||d.out).map(d=>`<div class="sp-finance-day"><b>${String(d.day).padStart(2,"0")}</b><div><span class="sp-finance-track"><i style="width:${Math.round(d.in/max*100)}%"></i></span><small>Entrada ${money(d.in/100)}</small><span class="sp-finance-track outgoing"><i style="width:${Math.round(d.out/max*100)}%"></i></span><small>Saída ${money(d.out/100)}</small></div></div>`).join("");
    const movementRows = movements.map(row =>
      '<article class="record-card finance-record" data-search="' + esc((row.description || "") + " " + (row.category || "")).toLocaleLowerCase("pt-BR") + '">' +
      '<span class="record-main"><b>' + esc(row.description || movementLabel(row.movement_type)) + '</b>' +
      '<small>' + dateLabel(row.created_at) + ' · ' + esc(row.category || movementLabel(row.movement_type)) +
      (row.payment_method ? ' · ' + esc(row.payment_method.replaceAll("_", " ")) : "") + '</small></span>' +
      '<span class="record-trailing"><b>' + (row.movement_type === "expense" ? "−" : "+") + money(row.amount) + '</b>' +
      '<small>' + esc(movementLabel(row.movement_type)) + '</small></span></article>'
    ).join("");
    const expenseRows = expenses.map(row =>
      '<article class="record-card finance-expense" data-search="' + esc((row.description || "") + " " + (row.supplier || "") + " " + (row.category || "")).toLocaleLowerCase("pt-BR") + '">' +
      '<span class="record-main"><b>' + esc(row.description || "Despesa sem descrição") + '</b>' +
      '<small>' + esc(row.category || "Sem categoria") + (row.supplier ? ' · ' + esc(row.supplier) : "") +
      ' · Vencimento: ' + dateLabel(row.due_date) + '</small></span>' +
      '<span class="record-trailing"><b>' + money(row.amount) + '</b><small>' + esc(expenseStatus(row.status)) + '</small></span></article>'
    ).join("");

    return '<div class="list-toolbar"><label>Período <input class="field" id="finance-month" type="month" value="'+esc(period)+'"></label><span class="result-count">'+esc(scope)+'</span><button class="btn secondary" type="button" data-export-finance>Exportar movimentos CSV</button></div><div class="metrics">' +
      metric("Entradas no caixa", money(incoming), "movimentos efetivos", "período selecionado") +
      metric("Saídas no caixa", money(outgoing), "movimentos efetivos", "período selecionado") +
      metric("Resultado dos movimentos", money(centsDifference(incoming,outgoing)), "entradas menos saídas", "não representa lucro contábil") +
      metric("Recebimentos líquidos de comandas",money(centsDifference(receipts,refunds)),"recebimentos menos estornos registrados no caixa","não inclui suprimentos")+
      metric("Despesas pendentes", money(pendingExpenses), "despesas cadastradas", "pendentes ou atrasadas") +
      '</div><section class="surface finance-section"><h2>Fluxo diário do caixa</h2><p class="muted">Entradas e saídas por data do movimento</p><div class="sp-finance-chart">'+(chart||'<div class="empty-state">Nenhum movimento no período.</div>')+'</div></section>' +
      '<div class="surface finance-section"><div class="section-heading"><div><h2>Movimentações do caixa</h2><p>' +
      esc(monthStart.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })) +
      '</p></div><span class="result-count">' + movements.length + ' registros</span></div>' +
      '<p class="demo-note">Inclui somente movimentos registrados no caixa no período selecionado. Estornos registrados como saídas já estão incluídos nas saídas do período.</p>' +
      '<div class="record-list">' + (movementRows || '<div class="empty-state">Nenhuma movimentação no caixa neste período.</div>') + '</div></div>' +
      '<div class="surface finance-section"><div class="section-heading"><div><h2>Despesas cadastradas</h2><p>Despesas pagas no período: ' + money(paidExpenses) + '</p></div>' +
      '<span class="result-count">' + expenses.length + ' registros</span></div>' +
      '<p class="demo-note">As despesas são compromissos cadastrados; não são somadas novamente às saídas do caixa. O resultado inclui todas as páginas consultadas.</p>' +
      '<div class="record-list">' + (expenseRows || '<div class="empty-state">Nenhuma despesa cadastrada.</div>') + '</div></div>';

}
