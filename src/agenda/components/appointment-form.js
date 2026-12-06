/** Componente: formulário de agendamento. Responsabilidade: montar campos, sugestões e dados para criação/edição; persistência fica no controlador. */
import { esc } from '../../utils.js';
import { mountAutocomplete } from '../../components/autocomplete.js';
import { supabase } from '../../supabase/client.js';
import { state } from '../../state.js';
import { parseBRL, formatSavedPhone } from '../../utils/input-masks.js';
import { reportError } from '../../utils/errors.js';

let cleanups=[];
function clearAppointmentAutocomplete(){cleanups.forEach(fn=>fn());cleanups=[];}

/**
 * Renderiza o formulário de criação ou edição de agendamento.
 * @param {object} options Agendamento existente ou valores iniciais de data, hora e profissional.
 * @returns {string} HTML do formulário com campos e estados iniciais.
 */
export function renderAppointmentForm({appointment=null,date='',time='',pro=null}={}) {
  const a=appointment||{};
  const selectedDate=a.date||date;
  const selectedTime=a.time||time||'09:00';
  const professionalId=a.professional_id||pro||'';
  const selectedProfessionalName=a.professionalName||(state.agendaProfessionals||[]).find(item=>item[3]===professionalId)?.[1]||'';
  return '<form class="agenda-form" data-agenda-form>'+

    '<label class="form-field"><span>Unidade</span><select name="branch_id" data-selected="'+esc(a.branch_id||state.branch?.id||'')+'" required><option value="">Carregando unidades…</option></select></label>'+
    '<label class="form-field"><span>Cliente</span><input id="appointment-customer-search" value="'+esc(a.name||'')+
'" placeholder="Buscar por nome ou WhatsApp" autocomplete="off" required></label>'+

    '<input type="hidden" name="customer_id" value="'+esc(a.customer_id||'')+
'">'+

    '<label class="form-field"><span>Telefone</span><input name="phone" type="tel" value="'+esc(formatSavedPhone(a.phone||''))+
'" placeholder="(00) 00000-0000"></label>'+

    '<label class="form-field"><span>Serviço</span><input id="appointment-service-search" value="'+esc(a.service||'')+
'" placeholder="Digite para buscar o serviço" autocomplete="off" required></label>'+

    '<input type="hidden" name="service_id" value="'+esc(a.service_id||'')+
'">'+

    '<label class="form-field"><span>Profissional</span><input id="appointment-professional-search" value="'+esc(selectedProfessionalName)+
'" placeholder="Digite para buscar o profissional" autocomplete="off" required></label>'+

    '<input type="hidden" name="professional_id" value="'+esc(professionalId)+
'">'+

    '<div class="agenda-form-row"><label class="form-field"><span>Data</span><input name="date" type="date" value="'+esc(selectedDate)+
'" required></label><label class="form-field"><span>Horário</span><input name="time" type="time" step="300" value="'+esc(selectedTime)+
'" required></label></div>'+

    '<div class="agenda-form-row"><label class="form-field"><span>Duração (minutos)</span><input name="duration" type="number" min="5" max="720" step="5" value="'+esc(a.duration||60)+
'" required></label><label class="form-field"><span>Valor previsto (R$)</span><input name="price" type="text" inputmode="decimal" data-mask="currency" value="'+esc(Number(a.price??0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}))+
'" placeholder="0,00" required></label></div>'+

    '<label class="form-field"><span>Observações</span><textarea name="notes" rows="2" placeholder="Informações adicionais">'+esc(a.notes||'')+
'</textarea></label>'+

    '<button class="btn primary full-width" type="submit">'+(a.id?'Salvar reagendamento':'Criar agendamento')+
'</button>'+

    '<p class="demo-note">A comanda não é aberta no agendamento. Ela será criada quando o cliente chegar e o atendimento for iniciado.</p></form>';
}

/**
 * Instala máscaras, autocomplete e eventos do formulário de agendamento.
 * @returns {void} Não retorna valor; registra os comportamentos no DOM atual.
 */
export function mountAppointmentForm(){
  clearAppointmentAutocomplete();
  const form=document.querySelector('[data-agenda-form]');
  if(!form||!state.organization?.id)return;
  const customerInput=form.querySelector('#appointment-customer-search');
  const serviceInput=form.querySelector('#appointment-service-search');
  const professionalInput=form.querySelector('#appointment-professional-search');
  const customerId=form.querySelector('[name="customer_id"]');
  const serviceId=form.querySelector('[name="service_id"]');
  const professionalId=form.querySelector('[name="professional_id"]');
  const phone=form.querySelector('[name="phone"]');
  const duration=form.querySelector('[name="duration"]');
  const price=form.querySelector('[name="price"]');
  const orgId=state.organization.id,userId=state.user?.id;
  const current=()=>form.isConnected&&state.organization?.id===orgId&&state.user?.id===userId;
  const branchSelect=form.querySelector('[name="branch_id"]');
  let branchOptions=[];
  let selectedServiceId=serviceId.value||null;
  const preferredBranchId=branchSelect.dataset.selected||state.branch?.id||'';
  professionalInput.disabled=true;
  customerInput.disabled=true;serviceInput.disabled=true;branchSelect.disabled=true;
  supabase.from('branches').select('id,name,is_main').eq('org_id',orgId).eq('active',true).order('name')
    .then(({data,error})=>{
      if(error)throw error;
      if(!current())return;
      branchOptions=data||[];branchSelect.disabled=false;
      const selected=preferredBranchId|| (branchOptions.length===1?branchOptions[0].id:'');
      branchSelect.innerHTML='<option value="">Selecione a unidade</option>'+branchOptions.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+(b.is_main?' · Principal':'')+'</option>').join('');
      if(selected&&branchOptions.some(b=>b.id===selected))branchSelect.value=selected;
      customerInput.disabled=serviceInput.disabled=professionalInput.disabled=!branchSelect.value;
      if(!branchOptions.length)branchSelect.innerHTML='<option value="">Nenhuma unidade ativa cadastrada</option>';
    })
    .catch(error=>{if(!current())return;branchSelect.disabled=false;branchSelect.innerHTML='<option value="">Falha ao carregar unidades</option>';reportError(error,{context:'Agenda > carregar unidades'});});
  branchSelect.addEventListener('change',()=>{
    customerInput.disabled=serviceInput.disabled=professionalInput.disabled=!branchSelect.value;
    for(const input of [customerInput,serviceInput,professionalInput]){input.value='';input.dispatchEvent(new Event('input'));}
  });

  cleanups.push(mountAutocomplete(customerInput,{
    search:async term=>{
      const digits=term.replace(/\D/g,'');
      const phoneSearch=/^[+()\d\s-]+$/.test(term)&&digits.length>=2;
      const pattern=phoneSearch?'%'+digits.split('').join('%')+'%':'%'+term+'%';
      const {data,error}=await supabase.from('customers').select('id,name,phone')
        .eq('org_id',orgId).eq('active',true).or('branch_id.eq.'+branchSelect.value+',branch_id.is.null').ilike(phoneSearch?'phone':'name',pattern).order('name').limit(8);
      if(error)throw error;return data||[];
    },
    rich:true,
    getLabel:item=>item.name,
    getSecondary:item=>formatSavedPhone(item.phone||'')||'WhatsApp não informado',
    placeholder:'Nenhum cliente encontrado',
    onSelect:item=>{customerId.value=item?.id||'';phone.value=formatSavedPhone(item?.phone||'');}
  }));
  cleanups.push(mountAutocomplete(serviceInput,{
    search:async term=>{
      const {data,error}=await supabase.from('services').select('id,name,price,duration_minutes,category')
        .eq('org_id',orgId).eq('active',true).or('branch_id.eq.'+branchSelect.value+',branch_id.is.null').ilike('name','%'+term+
'%').order('name').limit(8);
      if(error)throw error;return data||[];
    },
    rich:true,
    getLabel:item=>item.name,
    getSecondary:item=>Number(item.duration_minutes)+' min · '+Number(item.price).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),
    placeholder:'Nenhum serviço encontrado',
    onSelect:item=>{selectedServiceId=item?.id||null;serviceId.value=selectedServiceId||'';professionalId.value='';professionalInput.value='';professionalInput.dispatchEvent(new Event('input'));if(item){duration.value=String(item.duration_minutes);price.value=Number(item.price||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});}}
  }));
  cleanups.push(mountAutocomplete(professionalInput,{
    search:async term=>{
      let query=supabase.from('professionals').select('id,name,branch_id').eq('org_id',orgId).eq('active',true).ilike('name','%'+term+
'%').order('name').limit(8);
      if(branchSelect.value)query=query.or('branch_id.eq.'+branchSelect.value+',branch_id.is.null');
      if(selectedServiceId){
        const {data:links,error:linkError}=await supabase.from('professional_services').select('professional_id').eq('org_id',orgId).eq('service_id',selectedServiceId);
        if(linkError)throw linkError;
        const ids=[...new Set((links||[]).map(link=>link.professional_id))];
        if(!ids.length)return [];
        query=query.in('id',ids);
      }
      const {data,error}=await query;
      if(error)throw error;return data||[];
    },
    rich:true,
    getLabel:item=>item.name,
    placeholder:'Nenhum profissional habilitado encontrado',
    onSelect:item=>{professionalId.value=item?.id||'';}
  }));
}
/**
 * Remove recursos de autocomplete ao fechar o formulário.
 * @returns {void} Libera listeners e referências temporárias.
 */
export function unmountAppointmentForm(){clearAppointmentAutocomplete();}
