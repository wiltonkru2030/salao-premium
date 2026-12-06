/** Módulo Comissões. Responsabilidade: consultar comissões, registrar pagamentos autorizados e exibir histórico. */
import {renderCommissionsView} from "../modules/commissions/commissions.view.js";
import {beginPanelRead,commitPanelMarkup} from "../utils/panel-read.js";
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc, toast } from "../utils.js";
import { mountAutocomplete } from "../components/autocomplete.js";
import { findQuoteNamedOptions } from "../modules/quotes/services/quote-customer-search.js";
import { reportError } from "../utils/errors.js";
import { fetchCommissionPageData, fetchCommissionReferences } from "../modules/commissions/commissions.service.js";
import {bindCommissionEvents} from "../modules/commissions/commissions.controller.js";

let cleanupSearch=null;
let lastContext=null,version=0;
let selectedProfessionalFilter=null;
const money=value=>Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const canPay=()=>["owner","admin","manager","finance"].includes(state.membership?.role);
const canManageCommissionSettings=()=>["owner","admin"].includes(state.membership?.role);

/** Renderiza a página de Comissões e o estado inicial de carregamento. */
export function commissionsPage(){
 selectedProfessionalFilter=null;
 return head("Comissões","Valores gerados pelos atendimentos, histórico e pagamentos aos profissionais.")+


  '<div id="commissions-manager"><div class="empty-state">Carregando comissões do banco…</div></div>';
}

/** Carrega regras, lançamentos, pagamentos e referências de Comanda/recebimento da organização ativa; conecta somente ações autorizadas. */
export async function loadCommissionsPage({silent=false,canCommit=()=>true}={}){
 const host=document.querySelector("#commissions-manager");
 if(!host||!state.organization?.id)return;
 const read=beginPanelRead(host,{silent,canCommit});if(!read)return;
 if(!silent){cleanupSearch?.();cleanupSearch=null;}
 const context=JSON.stringify([state.organization?.id,state.user?.id,state.membership?.role,state.branch?.id||null,state.branch?.isAll===true]);
 const request=silent?version:++version;
 const current=()=>read.current()&&state.page==='Comissões'&&request===version&&context===JSON.stringify([state.organization?.id,state.user?.id,state.membership?.role,state.branch?.id||null,state.branch?.isAll===true]);
 if(!silent){if(lastContext!==context){selectedProfessionalFilter=null;lastContext=context;}host._commissionConfig=null;host.textContent="Carregando comissões…";}
 try{
  if(!state.branch?.id&&state.branch?.isAll!==true){if(current())host.textContent='Selecione uma unidade ativa para consultar as comissões.';return;}
  const orgId=state.organization.id;
  const isProfessional=state.membership?.role==="professional";
  const pageData=await fetchCommissionPageData({
   client:supabase,organizationId:orgId,isProfessional
  });
  const {commissions,professionals,payouts,productSetting,services,serviceRules}=pageData;
  const serviceMap=new Map(services.map(item=>[item.id,item]));
  const references=await fetchCommissionReferences({
   client:supabase,organizationId:orgId,commissions,isProfessional
  });
  if(!current())return;
  const {commissionItems,commissionPayments,commissionOrders}=references;
  const commissionItemMap=new Map(commissionItems.map(item=>[item.id,item]));
  const commissionPaymentMap=new Map(commissionPayments.map(payment=>[payment.id,payment]));
  const commissionOrderMap=new Map(commissionOrders.map(order=>[order.id,order]));
  const productCommissionEnabled=productSetting?.setting_value?.enabled===true;
  const productCommissionRate=Number(productSetting?.setting_value?.default_rate||0);
  const professionalMap=new Map(professionals.map(p=>[p.id,p]));
  const visible=selectedProfessionalFilter?commissions.filter(c=>c.professional_id===selectedProfessionalFilter):commissions;
  // Os handlers são registrados uma vez; mantenha os dados atuais da renderização no host.
  const html=renderCommissionsView({visible,professionalMap,commissionOrderMap,commissionItemMap,commissionPaymentMap,payouts:selectedProfessionalFilter?payouts.filter(p=>p.professional_id===selectedProfessionalFilter):payouts,professionals,services,serviceRules,serviceMap,productCommissionEnabled,productCommissionRate,canPay:canPay(),canManageCommissionSettings:canManageCommissionSettings()});

  host._commissionConfig={context,orgId,productSetting,serviceRules,professionalMap,visible};
  if(silent&&host._panelMarkup===html)return;
  cleanupSearch?.();cleanupSearch=null;
  commitPanelMarkup(host,html,{silent});
  const searchInput=host.querySelector("#commission-professional-search");
  if(searchInput){
   // Digitar não pode desmontar o campo: somente uma seleção ou o botão Todos altera o filtro.
   const appliedName=professionalMap.get(selectedProfessionalFilter)?.name||"";
   searchInput.value=appliedName;
   const restoreAppliedFilter=()=>{searchInput.value=professionalMap.get(selectedProfessionalFilter)?.name||"";};
   const dispose=mountAutocomplete(searchInput,{
    search:term=>findQuoteNamedOptions(professionals,term),
    getLabel:item=>item.name,
    placeholder:"Nenhum profissional encontrado",
    onSelect:item=>{
     if(!item||item.id===selectedProfessionalFilter)return;
     selectedProfessionalFilter=item.id;
     loadCommissionsPage();
    }
   });
   searchInput.addEventListener("blur",restoreAppliedFilter);
   cleanupSearch=()=>{dispose();searchInput.removeEventListener("blur",restoreAppliedFilter);};
  }

  bindCommissionEvents({host,state,supabase,toast,reportError,canPay,canManageCommissionSettings,money,refresh:loadCommissionsPage,clearFilter:()=>{selectedProfessionalFilter=null;}});
 }catch(error){
  if(!current())return;
  if(silent)throw error;
  host._commissionConfig=null;
  reportError(error,{context:"Comissões > carregar dados"});
  host.innerHTML='<div class="empty-state"><b>Não foi possível carregar as comissões.</b><small>Atualize a página e tente novamente.</small></div>';
 }finally{read.finish();}
}
