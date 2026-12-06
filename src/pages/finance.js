/**
 * Módulo Financeiro — SALÃO PREMIUM.
 * Consolida movimentações efetivas do caixa e compromissos registrados em despesas,
 * mantendo os dois conceitos separados para evitar duplicidade ou falsa leitura de saldo.
 * Todas as consultas são limitadas à organização ativa e continuam protegidas por RLS.
 */
import {beginPanelRead,commitPanelMarkup} from "../utils/panel-read.js";
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc } from "../utils.js";
import { reportError } from "../utils/errors.js";
import { renderFinanceWorkspace } from "../modules/finance/finance.view.js";
import {currentFinancialMonth,financialMonthBounds,downloadFinanceCsv} from "../modules/finance/finance-period.js";
import { fetchFinanceWorkspace } from "../modules/finance/finance.service.js";

/** Renderiza a estrutura inicial do Financeiro enquanto os dados reais são consultados. */
export function financePage() {
  return head("Financeiro", "Acompanhe entradas e saídas efetivas do caixa e despesas cadastradas.") +
    '<div id="finance-manager"><div class="empty-state">Carregando informações financeiras…</div></div>';
}

/**
 * Consulta movimentos de caixa e despesas da organização ativa sem realizar mutações.
 * O período mensal usa o mês corrente no fuso local do navegador.
 * @returns {Promise<void>} Atualiza a interface com os dados financeiros consultados.
 */
export async function loadFinancePage({silent=false,canCommit=()=>true}={}) {
  const host = document.querySelector("#finance-manager");
  const orgId = state.organization?.id;
  if (!host || !orgId) return;

  const branchId=state.branch?.id||null,userId=state.user?.id,allUnits=state.branch?.isAll===true,role=state.membership?.role;
  const period=host.dataset.period||currentFinancialMonth();
  host.dataset.period=period;
  const read=beginPanelRead(host,{silent,canCommit});if(!read)return;
  const request=String(Number(host.dataset.request||0)+(silent?0:1));if(!silent)host.dataset.request=request;
  const current=()=>read.current()&&state.page==='Financeiro'&&state.organization?.id===orgId&&(state.branch?.id||null)===branchId&&state.user?.id===userId&&host.dataset.request===request&&(state.branch?.isAll===true)===allUnits&&state.membership?.role===role&&host.dataset.period===period;
  if(!silent){delete host._financeExport;host.textContent="Carregando informações financeiras…";}
  if(!host.dataset.financeBound){host.dataset.financeBound="true";host.addEventListener("change",event=>{if(event.target.matches("#finance-month")&&event.target.value){host.dataset.period=event.target.value;loadFinancePage();}});host.addEventListener("click",event=>{if(event.target.closest("[data-export-finance]")){const data=host._financeExport;if(data?.current())downloadFinanceCsv("financeiro-"+data.period+".csv",data.rows);}if(event.target.closest("[data-retry-finance]"))loadFinancePage();});}
  try {
    if(!branchId&&!allUnits)throw new Error("Selecione uma unidade ativa.");
    const {start:monthStart,end:nextMonth,startIso,endIso}=financialMonthBounds(period);

    const {movements,expenses}=await fetchFinanceWorkspace({
      client:supabase,orgId,branchId,startIso,endIso,limit:500
    });

    if(!current())return;
    const scope=allUnits?"Todas as unidades autorizadas":state.branch?.name||"Unidade selecionada";
    commitPanelMarkup(host,renderFinanceWorkspace({movements,expenses,monthStart,nextMonth,period,scope}),{silent});
    host._financeExport={current:()=>host.isConnected&&state.page==="Financeiro"&&state.organization?.id===orgId&&state.user?.id===userId&&(state.branch?.id||null)===branchId&&(state.branch?.isAll===true)===allUnits&&state.membership?.role===role&&host.dataset.period===period&&host.dataset.request===request,period,rows:[["Período",period],["Unidade",scope],["Data","Tipo","Categoria","Descrição","Forma de pagamento","Valor (R$)"],...movements.map(m=>[new Date(m.created_at).toLocaleString("pt-BR"),m.movement_type==="expense"?"Saída":"Entrada",m.category,m.description,m.payment_method,Number(m.amount)])]};

  } catch (error) {
    if(!current())return;
    if(silent)throw error;
    const diagnostic = reportError(error, { context: "Financeiro > carregar indicadores", notify: false });
    host.innerHTML = '<div class="empty-state"><b>Não foi possível carregar o Financeiro.</b><small>Verifique sua conexão e suas permissões. Código ' + esc(diagnostic.id) + '</small><button type="button" class="btn secondary" data-retry-finance>Tentar novamente</button></div>';
  }finally{read.finish();}
}
