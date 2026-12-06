/**
 * Módulo Relatórios — SALÃO PREMIUM.
 * Consolida indicadores operacionais e financeiros a partir dos registros persistidos.
 * Os conceitos de recebimento, movimento de caixa, atendimento e comissão permanecem separados.
 */
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import {renderReportsView} from "../modules/reports/reports.view.js";
import { head, esc } from "../utils.js";
import { reportError } from "../utils/errors.js";
import {queryReports} from "../modules/reports/reports.service.js";
import {currentFinancialMonth,financialMonthBounds,downloadFinanceCsv,centsDifference} from "../modules/finance/finance-period.js";
import {calculateReportIndicators} from "../modules/reports/reports.rules.js";

const dateLabel = value => value.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

/** Renderiza os filtros e o estado inicial do relatório mensal. */
export function reportsPage() {
  const month = currentFinancialMonth();
  return head("Relatórios", "Indicadores operacionais e financeiros calculados a partir dos registros do salão.") +
    '<div id="reports-manager"><div class="list-toolbar reports-toolbar"><label class="search-box reports-month"><span>Período</span><input id="reports-month" type="month" value="' + month + '"></label><span class="result-count">Atualize o período para consultar os indicadores.</span></div><div class="empty-state">Carregando relatórios…</div></div>';
}

/**
 * Consulta recebimentos, caixa, comandas, atendimentos e comissões do tenant ativo.
 * A consulta é somente leitura e limitada ao mês escolhido pelo usuário.
 * @returns {Promise<void>} Atualiza a interface com os indicadores consultados.
 */
export async function loadReportsPage() {
  const host = document.querySelector("#reports-manager");
  const orgId = state.organization?.id;
  const monthInput = host?.querySelector("#reports-month");
  if (!host || !orgId || !monthInput) return;
  if (!["owner", "admin", "manager"].includes(state.membership?.role)) {
    host.innerHTML = '<div class="empty-state"><b>Acesso restrito.</b><small>Os relatórios estão disponíveis para proprietário, administrador e gerente.</small></div>';
    return;
  }

  const period = monthInput.value || currentFinancialMonth();
  host.dataset.period = period;
  const request=String(Number(host.dataset.request||0)+1);host.dataset.request=request;
  const userId=state.user?.id,role=state.membership?.role,branchId=state.branch?.id||null,allUnits=state.branch?.isAll===true;
  delete host._reportExport;
  const current=()=>host.isConnected&&state.page==='Relatórios'&&state.user?.id===userId&&state.membership?.role===role&&state.organization?.id===orgId&&(state.branch?.id||null)===branchId&&(state.branch?.isAll===true)===allUnits&&host.dataset.period===period&&host.dataset.request===request;
  host.querySelector("[data-export-report]")?.remove();
  try {
    if(!branchId&&!allUnits)throw new Error("Selecione uma unidade ativa.");
    const {start,startIso,endIso}=financialMonthBounds(period);
    host.querySelector(".result-count").textContent="Consultando "+dateLabel(start)+"…";
    const data=await queryReports({supabase,orgId,branchId,startIso,endIso});
    if(!current())return;
    const {payments,closedOrders,appointments}=data;
    const {received,refunded,cashIn,cashOut,generatedCommission,paidCommission,completedAppointments,cancelledAppointments,noShows,averageTicket,pendingOrders}=calculateReportIndicators(data);
    const scope=allUnits?"Todas as unidades autorizadas":state.branch?.name||"Unidade selecionada";
    host.innerHTML=renderReportsView({scope,branchId,period,start,payments,closedOrders,appointments,received,refunded,cashIn,cashOut,generatedCommission,paidCommission,completedAppointments,cancelledAppointments,noShows,averageTicket,pendingOrders});
    host.dataset.period = period;
    host._reportExport={current,period,rows:[["Período",period],["Unidade",scope],["Indicador","Valor"],["Recebimentos brutos (R$)",received],["Estornos (R$)",refunded],["Recebimentos líquidos (R$)",centsDifference(received,refunded)],["Entradas de caixa (R$)",cashIn],["Saídas de caixa (R$)",cashOut],["Resultado do caixa (R$)",centsDifference(cashIn,cashOut)],["Comissões geradas (R$)",generatedCommission],["Comissões pagas (R$)",paidCommission],["Atendimentos concluídos",completedAppointments],["Cancelamentos",cancelledAppointments],["Faltas",noShows],["Ticket médio (R$)",Math.round(averageTicket*100)/100],["Comandas do mês em aberto",pendingOrders],["Observação",branchId?"Comissões por origem do recebimento; sem vínculo excluídas":"Escopo autorizado pelo banco; caixa não representa lucro"]]};
  } catch (error) {
    if(!current())return;
    const diagnostic = reportError(error, { context: "Relatórios > consultar indicadores", notify: false });
    host.innerHTML = '<div class="list-toolbar reports-toolbar"><label>Período<input id="reports-month" type="month" value="' + esc(period) + '"></label><span class="result-count">Consulta indisponível</span><button type="button" class="btn secondary" data-retry-reports>Tentar novamente</button></div><div class="empty-state"><b>Não foi possível carregar os relatórios.</b><small>Verifique sua conexão e suas permissões. Código ' + esc(diagnostic.id) + '</small></div>';
  }
}

/** Registra a troca de mês sem recarregar a aplicação ou alterar dados financeiros. */
export function bindReportsPage() {
  const host = document.querySelector("#reports-manager");
  if (!host || host.dataset.bound === "true") return;
  host.dataset.bound = "true";
  host.addEventListener("click",event=>{if(event.target.closest("[data-retry-reports]"))loadReportsPage();if(event.target.closest("[data-export-report]")){const snapshot=host._reportExport;if(snapshot?.current())downloadFinanceCsv("relatorio-"+snapshot.period+".csv",snapshot.rows);}});
  host.addEventListener("change", event => {
    if (event.target.matches("#reports-month")) {
      host.dataset.period = event.target.value;
      loadReportsPage();
    }
  });
}
