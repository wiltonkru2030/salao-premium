/** Painel administrativo: inicializa sessão, tenant e recursos globais; delega os eventos da Agenda ao controlador de domínio. */
// Usa o alias renderApp para evitar colisão com a importação existente na base main durante o merge.
import {installVisibleSync} from "./utils/visible-sync.js";
import {loadCashPage} from "./pages/cash.js";
import {loadFinancePage} from "./pages/finance.js";
import {loadComandaPage,isComandaListVisible} from "./pages/comanda.js";
import {loadCommissionsPage} from "./pages/commissions.js";
import {panelOperationPending} from "./utils/panel-read.js";
import {loadAgendaPage,isAgendaLoading} from "./agenda/pages/agenda-page.js";
import { createPlatformAppearance, togglePlatformTheme } from './components/platform-appearance.js';
import { state } from './state.js';
import { installGlobalMasks } from './utils/input-masks.js';
import { installGlobalErrorHandlers, reportError } from './utils/errors.js';
import { startAuth, getCurrentUserContext } from './auth/auth.js';
import { installAgendaController } from './agenda/controllers/agenda-controller.js';
import { render as renderApp } from './layout/render.js';
import { supabase } from './supabase/client.js';
import { resolveBranchContext } from './modules/branches/branch-context.service.js';

// Inicializa máscaras, mensagens de erro e eventos da Agenda antes do primeiro render.
const appearance = createPlatformAppearance("salao-premium:admin-appearance");
installGlobalMasks();
installGlobalErrorHandlers();
installAgendaController();

// Carrega unidades ativas da organização e escolhe a matriz como contexto inicial.
async function refreshBranchContext() {
  // A consulta à filial pode terminar depois do logout ou troca de organização.
  const orgId=state.organization?.id,userId=state.user?.id;
  const isCurrent=()=>state.organization?.id===orgId&&state.user?.id===userId;
  try {
    const context=await resolveBranchContext({
      client:supabase,orgId,
      role:state.membership?.role,userId,
      previousBranchId:state.branch?.isAll?"__all__":state.branch?.id||null
    });
    if(!isCurrent())return;
    state.availableBranches=context.branches;
    state.branch=context.branch;
  } catch(error) {
    if(!isCurrent())return;
    state.availableBranches=[];
    state.branch=null;
    reportError(error,{context:"SaaS > carregar unidades"});
  }
}

// Tema é uma ação local de cabeçalho: não dispara carregadores de módulos.
document.addEventListener("click",event=>{
  if(event.target.closest("[data-platform-theme-toggle]"))togglePlatformTheme(appearance);
});
document.addEventListener("change",async event=>{
  if(event.target?.id==="branch-switcher") {
    const selectedValue=String(event.target.value||"");
    const selected=selectedValue==="__all__"
      ?{id:null,name:"Todas as unidades",isAll:true}
      :state.availableBranches.find(branch=>branch.id===selectedValue);
    if(!selected)return;
    state.branch=selected;
    state.agendaAppointments=[];
    state.agendaProfessionals=[];
    state.dbBlockedTimes=[];
    renderApp();
    return;
  }
  if(event.target?.id!=="tenant-switcher")return;
  const select=event.target,organizationId=String(select.value||"");
  if(!organizationId||organizationId===state.organization?.id)return;
  select.disabled=true;
  const previousUserId=state.user?.id;
  try{
    const context=await getCurrentUserContext(organizationId);
    if(!previousUserId||state.user?.id!==previousUserId||context.user?.id!==previousUserId)return;
    state.user=context.user;
    state.profile=context.profile;
    state.organization=context.organization;
    state.membership=context.membership;
    state.availableOrganizations=context.availableOrganizations||[];
    state.branch=null;
    await refreshBranchContext();
    // A saída da conta durante a consulta não pode reabrir o painel antigo.
    if(state.user?.id!==previousUserId||state.organization?.id!==organizationId)return;
    state.page="Dashboard";
    state.drawer=null;
    state.query="";
    state.filter="Todos";
    state.pro=0;
    state.date=new Date();
    state.agendaAppointments=[];
    state.agendaProfessionals=[];
    state.dbBlockedTimes=[];
    renderApp();
  }catch(error){
    reportError(error,{context:"SaaS > trocar organização"});
    select.value=state.organization?.id||"";
  }finally{
    if(select.isConnected)select.disabled=false;
  }
});

startAuth(async (context,isCurrent)=>{
  if(!isCurrent())return;
  state.user=context.user;
  state.profile=context.profile;
  state.organization=context.organization;
  state.membership=context.membership;
  state.availableOrganizations=context.availableOrganizations||[];
  state.branch=null;
  await refreshBranchContext();
  // Jamais renderizar uma sessão que foi substituída enquanto a filial carregava.
  if(!isCurrent())return;
  renderApp();
  // A tela inicial foi montada; erros posteriores pertencem ao tratamento global da aplicação.
  window.__SALAO_PREMIUM_BOOTED__=true;
});

// Uma única sincronização administrativa. Não consulta detalhes de comanda nem opera o Caixa.
const syncPages={
 Agenda:{selector:"#agenda-db-content",ready:()=>!isAgendaLoading(),refresh:options=>loadAgendaPage(options)},
 Caixa:{selector:"#cash-manager",refresh:options=>loadCashPage(options)},
 Financeiro:{selector:"#finance-manager",refresh:options=>loadFinancePage(options)},
 Comanda:{selector:"#comanda-manager",ready:isComandaListVisible,refresh:options=>loadComandaPage(null,options)},
 Comissões:{selector:"#commissions-manager",refresh:options=>loadCommissionsPage(options)}
};
if(import.meta.env?.VITE_QA_BUILD==="true"||import.meta.env?.VITE_VISIBLE_SYNC==="true")installVisibleSync({
 root:document.querySelector("#app"),
 getContext:()=>state.user&&state.organization&&Object.hasOwn(syncPages,state.page)?JSON.stringify([state.user.id,state.organization.id,state.membership?.role,state.branch?.id,state.branch?.isAll===true,state.page,state.date.getTime(),state.view,state.pro,state.query,state.filter,document.querySelector("#cash-manager")?.dataset.branchId,document.querySelector("#finance-manager")?.dataset.period]):null,
 eligible:()=>{
  const route=syncPages[state.page],host=route&&document.querySelector(route.selector);
  return Boolean(state.branch?.id||state.branch?.isAll===true)&&!state.drawer&&!state.dragId&&!state.mobileMenu&&!panelOperationPending(host)&&(route?.ready?.()??true);
 },
 refresh:current=>syncPages[state.page].refresh({silent:true,canCommit:current})
});
