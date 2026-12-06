/** SALÃO PREMIUM — Dashboard administrativo. Apresenta dados reais, sem métricas simuladas. */
import {state} from "../state.js";
import {supabase} from "../supabase/client.js";
import {head,btn,initials,esc} from "../utils.js";
import {reportError} from "../utils/errors.js";
import {beginPanelRead,commitPanelMarkup} from "../utils/panel-read.js";
import {fetchDashboard,canViewDashboardFinance} from "../modules/dashboard/dashboard.service.js";

const money=value=>Number(value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const dateLabel=date=>new Date(date).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"});
const timeLabel=date=>new Date(date).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
const icons={
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 people:'<circle cx="10" cy="8" r="3"/><path d="M4 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5"/>',
 wallet:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M21 10h-5a2 2 0 0 0 0 4h5"/>',
 scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 12 12M8 16 20 4"/>'
};
function indicator(label,value,detail,icon){
 return '<article class="sp-overview-card"><div class="sp-overview-card-top"><span>'+esc(label)+'</span><span class="sp-overview-card-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[icon]+'</svg></span></div><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></article>';
}
function appointmentRow(item){
 const confirmed=item.status==="confirmed";
 return '<div class="appointment-preview"><div class="sp-dashboard-time"><time datetime="'+esc(item.starts_at)+'">'+esc(timeLabel(item.starts_at))+'</time><small>'+esc(dateLabel(item.starts_at))+'</small></div><span class="avatar small">'+esc(initials(item.customer_name||"?"))+'</span><span class="preview-info"><b>'+esc(item.customer_name||"Cliente não informado")+'</b><small>'+esc(item.service_name||"Serviço não informado")+(item.professional_name?" · "+esc(item.professional_name):"")+'</small></span><span class="status '+(confirmed?"success":"warning")+'">'+(confirmed?"Confirmado":"Agendado")+'</span></div>';
}
function financeMarkup(finance,financeError,role){
 if(!canViewDashboardFinance(role))return "";
 if(!finance)return '<section class="surface sp-dashboard-finance"><h2>Recebimentos de comandas</h2><p class="empty-state" role="alert">Não foi possível consultar os indicadores financeiros. Os dados operacionais continuam disponíveis.</p></section>';
 const max=Math.max(1,...finance.week.map(item=>Math.abs(item.amount)));
 const chart=finance.week.map(({day,amount})=>{
  const size=Math.round(Math.abs(amount)/max*100);
  return '<div class="sp-dashboard-bar-row"><span>'+esc(dateLabel(day))+'</span><div class="sp-dashboard-bar-track" aria-hidden="true"><span class="'+(amount<0?"negative":"")+'" style="--bar-size:'+size+'%"></span></div><b>'+esc(money(amount))+'</b></div>';
 }).join("");
 return '<section class="sp-dashboard-finance"><div class="section-heading"><div><h2>Recebimentos de comandas</h2><p>Valores efetivamente recebidos, descontados os estornos na data do movimento.</p></div><button type="button" class="btn secondary" data-page="Financeiro">Ver financeiro</button></div><div class="sp-overview-metrics sp-dashboard-finance-metrics">'+
 indicator("Líquido hoje",money(finance.today),"Recebimentos menos estornos","wallet")+
 indicator("Líquido no mês",money(finance.month),"Não inclui suprimentos ou despesas","wallet")+
 indicator("Comissões a pagar",finance.pending===null?"—":money(finance.pending),finance.pending===null?"Selecione todas as unidades para consultar":"Pendentes e aprovadas · escopo autorizado","people")+
 '</div><section class="surface sp-dashboard-chart"><h3>Últimos 7 dias</h3><p>Recebimentos líquidos de comandas</p>'+chart+'</section></section>';
}
export function dashboard(){
 return head("Visão geral","Acompanhe os principais números e os próximos atendimentos do seu salão.",btn("＋ Novo agendamento","new-appointment","primary"))+'<div id="dashboard-db-content"><div class="empty-state" role="status">Carregando indicadores do salão…</div></div>';
}
export async function loadDashboard({silent=false,canCommit=()=>true}={}){
 const host=document.querySelector("#dashboard-db-content");
 if(!host||!state.user||!state.organization?.id)return;
 const orgId=state.organization.id,userId=state.user.id,branchId=state.branch?.id||null,allUnits=state.branch?.isAll===true,role=state.membership?.role;
 const read=beginPanelRead(host,{silent,canCommit});if(!read)return;
 const current=()=>read.current()&&state.page==="Dashboard"&&state.user?.id===userId&&state.organization?.id===orgId&&(state.branch?.id||null)===branchId&&(state.branch?.isAll===true)===allUnits&&state.membership?.role===role;
 if(!silent)host.innerHTML='<div class="empty-state" role="status">Carregando indicadores do salão…</div>';
 try{
  if(!branchId&&!allUnits){
   if(current())commitPanelMarkup(host,'<div class="empty-state">Nenhuma unidade ativa selecionada. Verifique a configuração das unidades.</div>',{silent});
   return;
  }
  const data=await fetchDashboard({client:supabase,orgId,branchId,allUnits,role});
  if(!current())return;
  const {appointments,upcoming,scheduled,completed,customers,professionals,services,finance,financeError,periods}=data;
  if(financeError)reportError(financeError,{context:"Dashboard > indicadores financeiros",notify:false});
  const scope=allUnits?"Todas as unidades autorizadas":state.branch?.name||"Unidade selecionada";
  const cards='<div class="sp-overview-metrics">'+
   indicator("Atendimentos de hoje",scheduled,"Inclui atendimentos já realizados","calendar")+
   indicator("Finalizados hoje",completed,"Agendamentos do dia concluídos","check")+
   indicator("Próximos agendamentos",upcoming,"Agendados e confirmados a partir de agora","clock")+
   indicator("Clientes ativos",customers,"Cadastros disponíveis no escopo","people")+'</div>';
  const rows=appointments.length?appointments.map(appointmentRow).join(""):'<div class="empty-state">Nenhum agendamento futuro encontrado.</div>';
  const html='<div class="sp-overview-intro"><div><span class="sp-overview-kicker">PAINEL OPERACIONAL</span><h2>Seu salão, em um só lugar.</h2><p>Resumo de '+esc(periods.dayStart.toLocaleDateString("pt-BR",{dateStyle:"full"}))+'</p></div><span class="sp-overview-live">'+esc(scope)+'</span></div>'+cards+
   '<div class="sp-overview-sections"><section class="surface sp-overview-appointments"><div class="section-heading"><div><h2>Próximos atendimentos</h2><p>Até 6 horários · data e hora</p></div><button type="button" class="btn secondary" data-page="Agenda">Ver agenda</button></div>'+rows+'</section><aside class="surface sp-overview-side"><h2>Equipe e catálogo</h2><strong>'+esc(professionals)+'</strong><small>Profissionais ativos</small><strong>'+esc(services)+'</strong><small>Serviços ativos disponíveis</small><div class="sp-overview-tip">Cadastros da unidade e compartilhados na organização.</div></aside></div>'+financeMarkup(finance,financeError,role);
  commitPanelMarkup(host,html,{silent});
 }catch(error){
  if(!current())return;
  if(silent)throw error;
  const diagnostic=reportError(error,{context:"Dashboard > carregar indicadores",notify:false});
  host.innerHTML='<div class="empty-state" role="alert"><b>Não foi possível carregar o painel.</b><small>Verifique sua conexão e suas permissões. Código '+esc(diagnostic.id)+'</small><button type="button" class="btn secondary" data-page="Dashboard">Tentar novamente</button></div>';
 }finally{read.finish();}
}
