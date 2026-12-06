/** Módulo de Orçamentos: propostas comerciais com itens, profissionais e regras de desconto por serviço. */
import {mountQuoteItemSearch} from "../modules/quotes/components/quote-item-search.js";
import {mountAutocomplete} from "../components/autocomplete.js";
import {findQuoteCustomers} from "../modules/quotes/services/quote-customer-search.js";
import {queryQuoteWorkspace} from "../modules/quotes/services/quote-query.service.js";
import {renderQuotePreview} from "../modules/quotes/components/quote-preview.js";
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc, toast } from "../utils.js";
import { reportError } from "../utils/errors.js";
import { renderQuoteBuilder, renderQuoteList } from "../modules/quotes/components/quote-components.js";
import { buildQuoteItem, makeQuotePayload, calculateQuoteTotals } from "../modules/quotes/quote.rules.js";
import { printQuoteDocument, openQuoteSchedule } from "../modules/quotes/services/quote-workflows.js";

/** @typedef {import("../types/tenant.types").TenantContext} TenantContext */
/** @typedef {import("../types/operations.types").QuoteRecord} QuoteRecord */

const money = value => Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const statusName = value => ({draft:"Rascunho",pending:"Em análise",accepted:"Aceito",rejected:"Recusado",expired:"Expirado",cancelled:"Cancelado"})[value] || value;
let loadVersion=0,quoteContext=null;
let customers = [], services = [], discountCatalog = [], professionals = [], professionalServices = [], items = [], selectedCustomer = null, discountRules = new Set(), maxDiscount = 0, allowFixedDiscount = true, activeQuote = null;

function allowed() { return ["owner","admin","manager","receptionist"].includes(state.membership?.role); }
function renderBuilder() {
  const host = document.querySelector("#quote-builder");
  if (!host) return;
  const notes = host.querySelector("#quote-notes")?.value || "";
  const validUntil = host.querySelector("#quote-valid-until")?.value || "";
  host.disposeCustomerSearch?.();
  host.disposeItemSearch?.();
  host.innerHTML = renderQuoteBuilder({
    notes, validUntil,
    items, selectedCustomer, services, professionals, discountRules,
    maxDiscount, allowFixedDiscount, discountCatalog,
    canManageSettings: ["owner","admin","manager"].includes(state.membership?.role)
  });
  host.disposeItemSearch = mountQuoteItemSearch(host, {services, professionals, professionalServices});
  const contactSearch = host.querySelector("#quote-customer-search");
  const summary = host.querySelector("#quote-selected-customer");
  const saveButton = host.querySelector("#quote-save");
  const scopedCustomers = customers;
  const context = quoteContext;
  const loadedVersion = loadVersion;
  host.disposeCustomerSearch = mountAutocomplete(contactSearch, {
    search: term => findQuoteCustomers(scopedCustomers, term),
    getLabel: customer => customer.name + (customer.phone ? " · " + customer.phone : ""),
    placeholder: "Cliente não encontrado",
    onSelect(customer) {
      const current = JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
      if (!host.isConnected || context !== current || loadedVersion !== loadVersion) return;
      selectedCustomer = customer;
      if (customer) contactSearch.value = customer.name;
      summary.textContent = customer
        ? "Cliente vinculado: " + customer.name + " · " + (customer.phone || "WhatsApp não informado")
        : "Selecione um cliente para continuar.";
      saveButton.disabled = saveButton.dataset.saving === "true" || !customer || !items.length;
    }
  });
}

function renderList(quotes, customersById) {
  const host = document.querySelector("#quotes-list");
  if (!host) return;
  host.innerHTML = renderQuoteList(quotes, customersById);
}

/** Inicializa a página de Orçamentos e limpa a seleção temporária da proposta. */
export function quotesPage() {
  selectedCustomer=null; items=[]; activeQuote=null;
  return head("Orçamentos","Crie propostas, apresente valores e acompanhe a decisão dos clientes.")+

    '<div id="quotes-manager"><div class="empty-state">Carregando orçamentos…</div></div>';
}
/**
 * Carrega clientes, serviços, profissionais, regras e orçamentos do tenant ativo.
 * @returns {Promise<void>} Atualiza a interface sem misturar dados de organizações.
 */
/** Carrega catálogo, regras comerciais e orçamentos do tenant ativo e conecta os fluxos da página. */
export async function loadQuotesPage() {
  const host=document.querySelector("#quotes-manager");
  if(!host||!state.organization?.id)return;
  const context=JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
  const version=++loadVersion;
  const isCurrent=()=>host.isConnected&&version===loadVersion&&context===JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
  if(quoteContext!==context){items=[];selectedCustomer=null;activeQuote=null;quoteContext=context;}
  host.dataset.quoteReady="";
  host.textContent="Carregando orçamentos…";
  try {
    if(!allowed()) throw new Error("Seu perfil não possui acesso ao módulo de orçamentos.");
    const orgId=state.organization.id;
    const branchId=state.branch?.id||null;
    if(!branchId&&state.branch?.isAll!==true){host.textContent="Selecione uma unidade ativa para consultar os orçamentos.";return;}
    const {customerResult,serviceResult,professionalResult,professionalServiceResult,quoteResult,settingResult,ruleResult,discountCatalogResult}=await queryQuoteWorkspace({supabase,orgId,branchId});
    if(!isCurrent())return;
    customers=customerResult.data||[]; services=serviceResult.data||[]; professionals=professionalResult.data||[]; professionalServices=professionalServiceResult.data||[];
    maxDiscount=Number(settingResult.data?.max_discount_percent||0);
    allowFixedDiscount=settingResult.data?.allow_fixed_discount!==false;
    discountRules=new Set((ruleResult.data||[]).map(r=>r.service_id));
    discountCatalog=discountCatalogResult.data||[];
    // Não sobrescrever regras da organização quando o catálogo estiver truncado.
    const rulesComplete=discountCatalog.length<1000&&(ruleResult.data||[]).length<1000;
    host.dataset.discountRulesComplete=String(rulesComplete);
    host.innerHTML='<div class="quote-page-grid"><div><div id="quote-builder"></div></div><div id="quotes-list"></div></div>';
    renderBuilder();
    renderList(quoteResult.data||[],new Map(customers.map(c=>[c.id,c.name])));
    host.dataset.quoteReady=context;
    host._quoteRows=quoteResult.data||[];
    if(host.dataset.bound==="true")return;
    host.dataset.bound="true";
    const current=()=>host.isConnected&&allowed()&&host.dataset.quoteReady===JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
    host.addEventListener("click",async e=>{
      if(!current()||host._quoteSaving)return;
      const operationVersion=loadVersion,detail=detailVersion;
      const stillCurrent=()=>current()&&operationVersion===loadVersion&&detail===detailVersion;
      const orgId=state.organization.id,branchId=state.branch?.id||null;
      if(e.target.closest("#quote-show-quick")){
        const dialog=host.querySelector("#quote-quick-customer");
        if(dialog&&!dialog.open){dialog.showModal();dialog.querySelector("[name=name]")?.focus();}
        return;
      }
      if(e.target.closest("#quote-quick-cancel,[data-close-quote-customer]")||e.target===host.querySelector("#quote-quick-customer")){
        host.querySelector("#quote-quick-customer")?.close();return;
      }
      if(e.target.closest("#quote-save")){
        if(!branchId){toast("Selecione uma unidade específica para gerar o orçamento.");return;}
        if(!selectedCustomer||!items.length){toast("Selecione um cliente e adicione ao menos um serviço.");return;}
        const button=host.querySelector("#quote-save");if(!button||button.disabled)return;host._quoteSaving=true;button.dataset.saving="true";button.disabled=true;button.textContent="Salvando orçamento…";
        try{
          const notes=host.querySelector("#quote-notes").value.trim(),validUntil=host.querySelector("#quote-valid-until").value||null;
          if(validUntil&&validUntil<new Date().toLocaleDateString("en-CA"))throw new Error("A validade não pode estar no passado.");
          const payload=makeQuotePayload(items);
          calculateQuoteTotals(items);
          const {data:quote,error}=await supabase.rpc("create_quote_with_items",{
            p_org_id:orgId,p_branch_id:branchId,p_customer_id:selectedCustomer.id,
            p_valid_until:validUntil,p_notes:notes,p_items:payload
          });
          if(error)throw error;
          if(!quote?.id)throw new Error("O servidor não confirmou o orçamento. Confira a lista antes de repetir.");
          if(!stillCurrent())return;
          items=[];selectedCustomer=null;
          toast("Orçamento #"+quote.quote_number+
" gerado e marcado como Em análise.");
          await openQuote(quote.id,orgId);
        }catch(error){if(stillCurrent())reportError(error,{context:"Orçamentos > gerar orçamento"});if(button.isConnected){button.dataset.saving="false";button.disabled=!selectedCustomer||!items.length;button.textContent="Gerar orçamento e deixar em análise";}}finally{host._quoteSaving=false;}
        return;
      }
      if(e.target.closest("#quote-add-item")){
        const service=services.find(s=>s.id===host.querySelector("#quote-service").dataset.selectedId);
        if(!service){toast("Selecione um serviço válido.");return;}
        try{
          if(items.length>=100)throw new Error("O orçamento permite até 100 serviços.");
          const professionalField=host.querySelector("#quote-professional");
          const professionalId=professionalField.dataset.selectedId;
          if(professionalField.value.trim()&&!professionalId)throw new Error("Selecione um profissional da lista ou deixe o campo em branco.");
          const professional=professionals.find(p=>p.id===professionalId)||null;
          if(professionalId&&!professional)throw new Error("Selecione um profissional válido.");
          const item=buildQuoteItem({service,professional,assignments:professionalServices,
            quantity:host.querySelector("#quote-quantity").value,
            discountMode:host.querySelector("#quote-discount-mode").value,
            discountValue:host.querySelector("#quote-discount").value,
            maxDiscount,allowFixedDiscount,discountAllowed:discountRules.has(service.id)});
          calculateQuoteTotals([...items,item]);
          items.push(item);
        }catch(error){toast(error.message);return;}
        renderBuilder();return;
      }
      const remove=e.target.closest("[data-remove-quote-item]");
      if(remove){items.splice(Number(remove.dataset.removeQuoteItem),1);renderBuilder();return;}
      const open=e.target.closest("[data-open-quote]");
      if(open){await openQuote(open.dataset.openQuote,orgId);return;}
      const status=e.target.closest("[data-quote-status]");
      if(status){await changeQuoteStatus(status.dataset.quoteId,status.dataset.quoteStatus,orgId);return;}
      if(e.target.closest("#quote-schedule")){try{await openQuoteSchedule({quote:activeQuote,orgId,supabase,host,esc,toast,reportError,loadQuotesPage,openQuote,isCurrent:stillCurrent});}catch(error){if(current())reportError(error,{context:"Orçamentos > preparar horários"});}return;}
      if(e.target.closest("#quote-print")){try{await printQuoteDocument({quote:activeQuote,orgId,supabase,state,esc,money,statusName,toast,isCurrent:stillCurrent});}catch(error){if(current())reportError(error,{context:"Orçamentos > imprimir PDF"});}return;}
      if(e.target.closest("#quote-whatsapp")){const phone=activeQuote?.customer?.phone||"";if(!phone){toast("Cadastre o WhatsApp do cliente para compartilhar.");return;}let digits=phone.replace(/\D/g,"");if(digits.length===10||digits.length===11)digits="55"+digits;window.open("https://wa.me/"+digits+
"?text="+encodeURIComponent("Olá! Seu orçamento do "+(state.organization?.name||"salão")+
" está pronto. Vou anexar o PDF nesta conversa."),"_blank","noopener");return;}
      if(e.target.closest("#quote-back")){detailVersion++;activeQuote=null;await loadQuotesPage();return;}
    });
    host.addEventListener("submit",async e=>{
      if(!current()||host._quoteSaving)return;
      const operationVersion=loadVersion,detail=detailVersion;
      const stillCurrent=()=>current()&&operationVersion===loadVersion&&detail===detailVersion;
      const orgId=state.organization.id,branchId=state.branch?.id||null;
      if(e.target.id==="quote-quick-customer-form"){
        e.preventDefault();const form=e.target,v=new FormData(form),name=String(v.get("name")||"").trim(),phone=String(v.get("phone")||"").trim();
        if(!branchId){toast("Selecione uma unidade antes de cadastrar o cliente.");return;}
        if(name.length<2||name.length>120||!phone||![10,11].includes(phone.replace(/\D/g,"").length)){toast("Informe nome e WhatsApp válido com DDD.");return;}
        const duplicate=customers.find(c=>String(c.phone||"").replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"")===phone.replace(/\D/g,""));
        if(duplicate){toast("Já existe um cliente com este WhatsApp. Selecione o cadastro existente na busca.");return;}
        const button=form.querySelector('[type=submit]');if(!button||button.disabled)return;button.disabled=true;host._quoteSaving=true;
        try{const {data,error}=await supabase.from("customers").insert({org_id:orgId,branch_id:branchId,name,phone}).select("id,name,phone").single();if(error)throw error;if(!stillCurrent())return;customers.push(data);selectedCustomer=data;host.querySelector("#quote-quick-customer")?.close();toast("Cliente cadastrado e vinculado ao orçamento.");renderBuilder();}
        catch(error){if(stillCurrent())reportError(error,{context:"Orçamentos > cadastro rápido"});}finally{host._quoteSaving=false;if(button.isConnected)button.disabled=false;}
      }
      if(e.target.id==="quote-discount-settings"){
        e.preventDefault();const form=e.target,percent=Number(new FormData(form).get("max_discount_percent"));
        if(!["owner","admin","manager"].includes(state.membership?.role))return;
        const button=form.querySelector('[type=submit]');if(!button||button.disabled)return;
        if(host.dataset.discountRulesComplete!=="true"){toast("O catálogo de regras está incompleto. Não foi possível salvar com segurança.");return;}
        if(!Number.isFinite(percent)||percent<0||percent>100||Number(percent.toFixed(2))!==percent){toast("Informe um limite entre 0 e 100%.");return;}
        const selected=[...form.querySelectorAll('[name="discount_service"]:checked')].map(el=>el.value),fixedAllowed=form.querySelector('[name="allow_fixed_discount"]').checked;
        button.disabled=true;host._quoteSaving=true;
        try{
          const {error}=await supabase.rpc("save_quote_discount_settings",{
            p_org_id:orgId,p_max_discount_percent:percent,p_allow_fixed_discount:fixedAllowed,p_service_ids:selected
          });
          if(error)throw error;
          if(!stillCurrent())return;
          maxDiscount=percent;allowFixedDiscount=fixedAllowed;discountRules=new Set(selected);toast("Regras de desconto salvas.");renderBuilder();
        }catch(error){if(stillCurrent())reportError(error,{context:"Orçamentos > regras de desconto"});}finally{host._quoteSaving=false;if(button.isConnected)button.disabled=false;}
      }
    });

  } catch(error) {
    if(!isCurrent())return;
    host.dataset.quoteReady="";
    reportError(error,{context:"Orçamentos > carregar"});
    host.innerHTML='<div class="empty-state">Não foi possível carregar os orçamentos. Confira suas permissões e tente novamente.</div>';
  }
}
async function changeQuoteStatus(id,status,orgId){
  const update=status==="accepted"?{status,accepted_at:new Date().toISOString()}:status==="rejected"?{status,rejected_at:new Date().toISOString()}:{status};
  const previous=activeQuote?.id===id?activeQuote.status:null;
  if(!previous||!(previous==="pending"&&["accepted","rejected"].includes(status)||previous==="accepted"&&status==="cancelled"))return;
  const context=quoteContext,version=loadVersion;
  const {data,error}=await supabase.from("quotes").update(update).eq("org_id",orgId).eq("id",id).eq("status",previous).select("id").maybeSingle();
  if(context!==quoteContext||version!==loadVersion)return;
  if(error||!data){reportError(error||new Error("O orçamento foi alterado. Atualize a lista."),{context:"Orçamentos > alterar status"});return;}
  toast("Status do orçamento atualizado.");await loadQuotesPage();
}
let detailVersion=0;
/** Consulta proposta e descarta respostas de telas antigas. */
async function openQuote(id,orgId){
  const host=document.querySelector("#quotes-manager");
  if(!host||!id||orgId!==state.organization?.id)return;
  const version=++detailVersion,context=host.dataset.quoteReady,load=loadVersion;
  const current=()=>host.isConnected&&version===detailVersion&&load===loadVersion&&context===host.dataset.quoteReady&&context===JSON.stringify([state.organization?.id,state.user?.id,state.branch?.id||null,state.branch?.isAll===true,state.membership?.role]);
  try{
  let quoteQuery=supabase.from("quotes").select("*,customers(id,name,phone)").eq("org_id",orgId).eq("id",id);
  if(state.branch?.id)quoteQuery=quoteQuery.eq("branch_id",state.branch.id);
  const [quoteResult,itemResult,professionalResult]=await Promise.all([
    quoteQuery.single(),
    supabase.from("quote_items").select("id,description,quantity,unit_price,discount_amount,total,duration_minutes,professional_id").eq("org_id",orgId).eq("quote_id",id).order("sort_order"),
    supabase.from("professionals").select("id,name").eq("org_id",orgId)
  ]);
  if(quoteResult.error)throw quoteResult.error;if(itemResult.error)throw itemResult.error;if(professionalResult.error)throw professionalResult.error;
  if(!current())return;
  const professionalNames=new Map((professionalResult.data||[]).map(p=>[p.id,p.name]));
  activeQuote={...quoteResult.data,customer:quoteResult.data.customers,items:(itemResult.data||[]).map(item=>({...item,professionalName:professionalNames.get(item.professional_id)||"Profissional a definir"}))};
  host.innerHTML=renderQuotePreview(activeQuote);
  }catch(error){if(current())reportError(error,{context:"Orçamentos > abrir proposta"});}
}
