/**
 * Casos de uso da Agenda: validação, gravação e integração com Comanda.
 * Funções recebem o estado autenticado e executam operações persistentes com org_id.
 */
import { allowedAppointmentActions, canReschedule } from "../utils/appointment-state.js";
import { startAgendaOrder } from "../services/agenda-order.service.js";
import { state } from "../../state.js";
import { $, toast } from "../../utils.js";
import { parseBRL } from "../../utils/input-masks.js";
import { reportError } from "../../utils/errors.js";
import { render } from "../../layout/render.js";
import { appointmentDrawer, renderDrawer, openDrawer } from "../../components/drawer.js";
import { supabase } from "../../supabase/client.js";
import { loadAgendaPage, refreshAgendaContent, findAppointmentView } from "../pages/agenda-page.js";
import { dateKey, addDays } from "../utils/date.utils.js";

// Conversores de data/horário usados pelos formulários da Agenda.
/**
 * Converte uma chave de data da agenda em objeto Date local.
 * @param {string} key Data no formato AAAA-MM-DD.
 * @returns {Date} Data local correspondente; pode ser Invalid Date se a chave estiver incorreta.
 */
export function dateFromKey(key) {
  const parts=String(key).split('-').map(Number);
  return new Date(parts[0],parts[1]-1,parts[2]);
}
/**
 * Combina data e hora locais em um timestamp ISO.
 * @param {string} date Data no formato AAAA-MM-DD.
 * @param {string} time Hora no formato HH:mm.
 * @returns {Date} Instante local combinado para validação e persistência.
 * @throws {Error} Quando data ou hora são inválidas.
 */
export function makeTimestamp(date,time) {
  const value=new Date(String(date)+'T'+String(time)+':00');
  if(Number.isNaN(value.getTime())) throw new Error('Data ou horário inválido.');
  return value;
}
function durationBetween(start,end) {
  return Math.max(5,Math.round((end.getTime()-start.getTime())/60000));
}
/**
 * Renderiza a linha de ações disponíveis para um agendamento selecionado.
 * @returns {string} HTML dos botões de ação autorizados.
 */
export function appointmentActionRow() {
  return state.drawer?.appointment || null;
}
// Atualiza calendário e painel de detalhes após uma mutação.
async function refreshAgendaAndDrawer() {
  await loadAgendaPage();
  if(state.drawer?.appointment) {
    const current=findAppointmentView(state.drawer.appointment.id);
    state.drawer=current?{...state.drawer,appointment:current}:null;
    renderDrawer();
  }
}
// Busca comandas reutilizáveis e decide o vínculo antes de criar o agendamento.
async function findOpenCustomerOrders(customerId,branchId) {
  // Reutilização restrita à unidade do atendimento; null representa caixa/unidade legada.
  let query=supabase.from('service_orders')
    .select('id,order_number,status')
    .eq('org_id',state.organization.id)
    .eq('customer_id',customerId)
    .in('status',['open','in_progress']);
  query=branchId?query.eq('branch_id',branchId):query.is('branch_id',null);
  const {data,error}=await query.order('created_at',{ascending:false}).limit(20);
  if(error) throw error;
  return data||[];
}
async function selectExistingOrder(orders) {
  if(!orders.length)return {orderId:null,forceNew:false};
  if(orders.length===1) {
    const reuse=window.confirm('Este cliente já possui a comanda #'+orders[0].order_number+' em aberto.\\n\\nOK: manter a mesma comanda.\\nCancelar: criar uma nova quando o atendimento começar.');
    return reuse?{orderId:orders[0].id,forceNew:false}:{orderId:null,forceNew:true};
  }
  const details=orders.map(order=>'#'+order.order_number+' · '+order.status).join('\\n');
  const answer=window.prompt('O cliente possui comandas em aberto. Digite o número da comanda que deseja manter. Deixe vazio para criar uma nova.\\n\\n'+details,'');
  if(answer===null)return null;
  if(!answer.trim())return {orderId:null,forceNew:true};
  const chosen=orders.find(order=>String(order.order_number)===answer.trim());
  if(!chosen){toast('Número de comanda não encontrado.');return null;}
  return {orderId:chosen.id,forceNew:false};
}
// Valida e persiste criação/edição de agendamento no Supabase.
/**
 * Valida e persiste um agendamento novo ou editado.
 * @param {HTMLFormElement} form Formulário com os dados do agendamento.
 * @returns {Promise<void>} Conclui a gravação e atualiza a agenda.
 * @throws {Error} Em falha de validação ou persistência, tratada pela interface.
 */
export async function saveAppointment(form) {
  const orgId=state.organization?.id,userId=state.user?.id,drawer=state.drawer;
  const existing=appointmentActionRow();
  const current=()=>state.organization?.id===orgId&&state.user?.id===userId&&state.drawer===drawer&&form.isConnected;
  if(!orgId||!userId||!drawer)throw new Error('Abra novamente o formulário de agendamento.');
  const values=new FormData(form);
  const customerId=String(values.get('customer_id')||'');
  const serviceId=String(values.get('service_id')||'');
  const professionalId=String(values.get('professional_id')||'');
  const branchId=String(values.get('branch_id')||'');
  const date=String(values.get('date')||'');
  const time=String(values.get('time')||'');
  const duration=Number(values.get('duration'));
  const price=parseBRL(values.get('price'));
  const notes=String(values.get('notes')||'').trim();
  if(!branchId)throw new Error('Selecione a unidade onde o atendimento será realizado.');
  if(!customerId||!serviceId||!professionalId)throw new Error('Escolha o cliente, serviço e profissional nas sugestões.');
  if(!date||!time||!Number.isInteger(duration)||duration<5||duration>720||!Number.isFinite(price)||price<0)throw new Error('Confira data, horário, duração e valor.');
  const start=makeTimestamp(date,time);
  const end=new Date(start.getTime()+duration*60000);
  const [customerResult,serviceResult,professionalResult,branchResult]=await Promise.all([
    supabase.from('customers').select('id,name,phone').eq('org_id',state.organization.id).eq('id',customerId).eq('active',true).maybeSingle(),
    supabase.from('services').select('id,name,price,duration_minutes').eq('org_id',state.organization.id).eq('id',serviceId).eq('active',true).maybeSingle(),
    supabase.from('professionals').select('id,name,branch_id').eq('org_id',state.organization.id).eq('id',professionalId).eq('active',true).maybeSingle(),
    supabase.from('branches').select('id,name,active').eq('org_id',state.organization.id).eq('id',branchId).eq('active',true).maybeSingle()
  ]);
  if(customerResult.error)throw customerResult.error;
  if(serviceResult.error)throw serviceResult.error;
  if(professionalResult.error)throw professionalResult.error;
  if(branchResult.error)throw branchResult.error;
  if(!customerResult.data||!serviceResult.data||!professionalResult.data||!branchResult.data)throw new Error('Um dos registros selecionados não existe ou está inativo.');
  if(professionalResult.data.branch_id&&professionalResult.data.branch_id!==branchId)throw new Error('O profissional selecionado não atende nesta unidade.');

  if(!current())return;
  if(state.membership?.role==='professional') {
    const ownProfessionalIds=new Set((state.agendaProfessionals||[]).map(item=>item[3]));
    if(existing?.id)throw new Error('O perfil profissional não pode editar ou reagendar atendimentos existentes.');
    if(!ownProfessionalIds.has(professionalId))throw new Error('Você só pode agendar para o seu próprio perfil profissional.');
  }
  const payload={
    org_id:state.organization.id,
    branch_id:branchId,
    customer_id:customerId,
    professional_id:professionalId,
    service_id:serviceId,
    customer_name:customerResult.data.name,
    customer_phone:String(values.get('phone')||customerResult.data.phone||'').trim()||null,
    service_name:serviceResult.data.name,
    professional_name:professionalResult.data.name,
    starts_at:start.toISOString(),
    ends_at:end.toISOString(),
    price,
    notes:notes||null,
    booking_source:state.membership?.role==='professional'?'professional':'salon'
  };

  if(existing?.id) {
    if(!canReschedule(existing.dbStatus))throw new Error('Um atendimento iniciado ou concluído não pode ser reagendado por este formulário.');
    if(existing.service_order_id && (
      existing.customer_id!==customerId ||
      existing.service_id!==serviceId ||
      existing.professional_id!==professionalId ||
      (existing.branch_id||null)!==(branchId||null)
    )) throw new Error('Este horário já está vinculado a uma comanda. Para manter o histórico correto, altere somente data, horário e observações.');
    delete payload.booking_source; // Preserva a origem histórica em reagendamentos.
    payload.status=existing.dbStatus||'scheduled';
    payload.service_order_id=existing.customer_id===customerId?existing.service_order_id:null;
    payload.comanda_strategy=payload.service_order_id?'reuse_open':'new_on_arrival';
    const {data,error}=await supabase.from('appointments').update(payload)
      .eq('org_id',orgId).eq('id',existing.id).eq('status',existing.dbStatus).eq('updated_at',existing.updated_at).select('id').maybeSingle();
    if(error)throw error;
    if(!data)throw new Error('O agendamento foi alterado. Atualize a agenda antes de reagendar.');
    if(!current())return;
    state.drawer=null;
    renderDrawer();
    await loadAgendaPage();
    toast('Agendamento atualizado no banco.');
    return;
  }

  payload.status='scheduled';
  payload.comanda_strategy='new_on_arrival';
  payload.service_order_id=null;
  const activeOrders=await findOpenCustomerOrders(customerId,branchId);
  if(activeOrders.length) {
    const choice=await selectExistingOrder(activeOrders);
    if(choice===null)return;
    if(choice.orderId) {
      payload.service_order_id=choice.orderId;
      payload.comanda_strategy='reuse_open';
    } else if(choice.forceNew) {
      payload.comanda_strategy='force_new_on_arrival';
    }
  }
  if(!current())return;
  const {error}=await supabase.from('appointments').insert({...payload,created_by:userId});
  if(error)throw error;
  if(!current())return;
  state.drawer=null;
  renderDrawer();
  await loadAgendaPage();
  toast('Agendamento criado. Nenhuma comanda foi aberta.');
}
// Atualiza status e timestamps de chegada, cancelamento ou conclusão.
/**
 * Altera o status de um agendamento com validação de transição.
 * @param {object} appointment Agendamento selecionado.
 * @param {string} status Novo status permitido.
 * @returns {Promise<void>} Atualiza o registro e a agenda.
 * @throws {Error} Quando a transição não é permitida ou o banco falha.
 */
export async function updateAppointmentStatus(appointment,status) {
  if(state.membership?.role==='professional')throw new Error('Esta alteração de status deve ser realizada pela recepção ou administração.');
  const orgId=state.organization?.id,userId=state.user?.id,drawer=state.drawer;
  const changes={status};
  if(status==='arrived')changes.arrived_at=new Date().toISOString();
  if(status==='cancelled')changes.cancelled_at=new Date().toISOString();
  if(status==='completed')changes.completed_at=new Date().toISOString();
  const {data,error}=await supabase.from('appointments').update(changes)
    .eq('org_id',orgId).eq('id',appointment.id).eq('status',appointment.dbStatus).eq('updated_at',appointment.updated_at).select('id').maybeSingle();
  if(error)throw error;
  if(!data)throw new Error('O agendamento mudou. Atualize a agenda e tente novamente.');
  if(state.organization?.id!==orgId||state.user?.id!==userId||state.drawer!==drawer)return;
  state.drawer=null;
  renderDrawer();
  await loadAgendaPage();
}
// Solicita ao backend a abertura transacional da comanda.
/**
 * Localiza ou inicia a comanda vinculada ao agendamento sem duplicá-la.
 * @param {object} appointment Agendamento que será atendido.
 * @returns {Promise<void>} Abre a comanda existente ou recém-criada.
 * @throws {Error} Quando o vínculo ou a abertura da comanda falhar.
 */
export async function openAppointmentOrder(appointment) {
  const orgId=state.organization?.id,userId=state.user?.id;
  if(appointment.dbStatus==='cancelled'||appointment.dbStatus==='completed'||appointment.dbStatus==='no_show') {
    throw new Error('Este agendamento não pode abrir uma comanda.');
  }
  let existingId=appointment.service_order_id||null;
  // Uma comanda já vinculada prevalece sobre a preferência de criar uma nova.
  let forceNew=!existingId&&appointment.comanda_strategy==='force_new_on_arrival';
  if(!existingId&&!forceNew) {
    const orders=await findOpenCustomerOrders(appointment.customer_id,appointment.branch_id);
    const choice=await selectExistingOrder(orders);
    if(choice===null)return;
    existingId=choice.orderId;
    forceNew=choice.forceNew;
  }
  if(state.organization?.id!==orgId||state.user?.id!==userId)throw new Error("O contexto do salão mudou. Abra o atendimento novamente.");
  const result=await startAgendaOrder({client:supabase,orgId,appointment,existingId,forceNew});
  if(state.organization?.id!==orgId||state.user?.id!==userId)return;
  state.drawer=null;
  renderDrawer();
  await loadAgendaPage();
  const count=Number(result?.service_count||1);
  toast('Comanda #'+result.order_number+' aberta com '+count+' serviço(s).');
}
// Roteia ações do drawer para os fluxos de Agenda correspondentes.
/**
 * Despacha uma ação solicitada no drawer do agendamento.
 * @param {string} action Código da ação clicada.
 * @returns {Promise<void>} Executa a ação e atualiza a interface.
 */
export async function handleAppointmentAction(action) {
  const appointment=appointmentActionRow();
  if(!appointment)return;
  if(!allowedAppointmentActions(appointment.dbStatus,state.membership?.role).includes(action))throw new Error('Esta ação não está disponível para o status atual do atendimento.');
  if(action==='reschedule') {
    state.drawer.editing=true;
    renderDrawer();
    return;
  }
  if(action==='confirm') {
    await updateAppointmentStatus(appointment,'confirmed');
    toast('Agendamento confirmado.');
    return;
  }
  if(action==='arrived') {
    await updateAppointmentStatus(appointment,'arrived');
    toast('Chegada do cliente registrada. Agora você pode abrir a comanda.');
    return;
  }
  if(action==='open-order') {
    await openAppointmentOrder(appointment);
    return;
  }
  if(action==='cancel') {
    if(!window.confirm('Cancelar este horário? A comanda vinculada também será cancelada quando não houver outro agendamento ativo nela.'))return;
    await updateAppointmentStatus(appointment,'cancelled');
    toast('Horário cancelado e vínculos sincronizados.');
    return;
  }
  if(action==='delete') {
    if(state.membership?.role==='professional')throw new Error('O perfil profissional não pode excluir agendamentos.');
    if(!window.confirm('Excluir este agendamento? Ele ficará disponível em Recuperar por 30 dias.'))return;
    const orgId=state.organization?.id,userId=state.user?.id,drawer=state.drawer;
    const {data,error}=await supabase.from('appointments').delete()
      .eq('org_id',orgId).eq('id',appointment.id).eq('status',appointment.dbStatus).eq('updated_at',appointment.updated_at).select('id').maybeSingle();
    if(error)throw error;
    if(!data)throw new Error('O agendamento mudou ou não pode ser excluído. Atualize a agenda.');
    if(state.organization?.id!==orgId||state.user?.id!==userId||state.drawer!==drawer)return;
    state.drawer=null;
    renderDrawer();
    await loadAgendaPage();
    toast('Agendamento excluído e enviado para Recuperar.');
  }
}
// Valida conflitos e persiste bloqueios de disponibilidade.
/**
 * Valida e grava um bloqueio de horário ou intervalo do profissional.
 * @param {HTMLFormElement} form Formulário com data, horário e motivo.
 * @returns {Promise<void>} Persiste o bloqueio e atualiza a agenda.
 * @throws {Error} Quando o período conflita ou a gravação falha.
 */
export async function saveBlockTime(form) {
  const orgId=state.organization?.id,userId=state.user?.id,branchId=state.branch?.id,drawer=state.drawer;
  if(!orgId||!userId||!branchId)throw new Error('Selecione uma unidade específica para bloquear o horário.');
  const current=()=>state.organization?.id===orgId&&state.user?.id===userId&&state.branch?.id===branchId&&state.drawer===drawer&&form.isConnected;
  const values=new FormData(form);
  const professionalId=String(values.get('professional_id')||'');
  const date=String(values.get('date')||'');
  const startTime=String(values.get('start')||'');
  const endTime=String(values.get('end')||'');
  const reason=String(values.get('reason')||'').trim();
  if(state.membership?.role==='professional' && !(state.agendaProfessionals||[]).some(item=>item[3]===professionalId))throw new Error('Você só pode bloquear seus próprios horários.');
  if(!professionalId||!date||!startTime||!endTime||!reason)throw new Error('Preencha todos os campos do bloqueio.');
  const start=makeTimestamp(date,startTime),end=makeTimestamp(date,endTime);
  if(end<=start)throw new Error('O horário final deve ser posterior ao inicial.');
  const {data:appointments,error:appointmentError}=await supabase.from('appointments')
    .select('id,customer_name').eq('org_id',state.organization.id).eq('professional_id',professionalId)
    .not('status','in','(cancelled,no_show)').lt('starts_at',end.toISOString()).gt('ends_at',start.toISOString()).limit(1);
  if(appointmentError)throw appointmentError;
  if(appointments?.length)throw new Error('Já existe um agendamento neste intervalo ('+appointments[0].customer_name+').');
  if(!current())return;
  const {error}=await supabase.from('appointment_blocks').insert({
    org_id:orgId,branch_id:branchId,professional_id:professionalId,
    starts_at:start.toISOString(),ends_at:end.toISOString(),reason,created_by:userId
  });
  if(error)throw error;
  if(!current())return;
  state.drawer=null;
  renderDrawer();
  await loadAgendaPage();
  toast('Bloqueio salvo no banco.');
}

// Delegação global de cliques: menu, navegação, Agenda, drawers e ações.
