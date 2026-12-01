/**
 * Tela de agendamentos da cliente.
 * Responsabilidade: apresentar histórico real, estados de carregamento, vazio e erro.
 * Ecossistema: PWA da cliente SALÃO PREMIUM.
 */
import { escapeClientHtml } from "./view-utils.js";
import {STATUS_LABELS,salonKey,filterAppointments,groupVisibleAppointments} from "../utils/appointment-history.js";
import {customerIcon} from "./customerIcons.js";

/** Formata data/hora em pt-BR sem presumir fuso diferente do aparelho. */
function dateTime(value,timezone) {
  if(!value)return "Data não disponível";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Data não disponível";
  try{return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short",timeZone:timezone||undefined }).format(date);}catch{return new Intl.DateTimeFormat("pt-BR",{dateStyle:"medium",timeStyle:"short"}).format(date);}
}

/** Formata preço usando a moeda brasileira. */
function money(value) {
  const amount = Number(value);
  if (value==null||value===""||!Number.isFinite(amount)) return "Valor não disponível";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(amount);
}

/**
 * Renderiza a lista recebida do serviço autenticado.
 * @param {object} options Estado da tela.
 * @param {Array<object>} [options.appointments=[]] Agendamentos da própria cliente.
 * @param {boolean} [options.loading=false] Indica consulta em andamento.
 * @param {string} [options.error=""] Mensagem segura de erro.
 * @returns {string} HTML da tela.
 */
export function renderAppointmentsView({ appointments = [], loading = false, error = "", changeOptions = [], change = null,focusedAppointment=null,filters={tab:"all"},now=Date.now() } = {}) {
  const all=appointments;const visible=focusedAppointment?appointments.filter(item=>item.appointment_id===focusedAppointment):filterAppointments(appointments,filters,now);
  const controls=focusedAppointment?"":renderHistoryFilters(all,filters);
  const heading = (focusedAppointment?'<button class="text-button" data-action="show-all-appointments">‹ Ver todos os agendamentos</button>':'')+'<div class="page-heading"><span class="eyebrow">SUA ROTINA</span><h1>Agendamentos</h1><p>Seus próximos horários e seu histórico em um só lugar.</p></div>';
  if (loading) {
    return '<section class="page-content">' + heading + '<div class="empty-state" role="status"><span class="spinner" aria-hidden="true"></span><p>Carregando seus agendamentos…</p></div></section>';
  }
  if (error) {
    return '<section class="page-content">' + heading +
      '<div class="empty-state"><h3>Não foi possível carregar</h3><p>' + escapeClientHtml(error) + '</p><button class="client-button compact" data-action="reload-appointments">Tentar novamente</button></div></section>';
  }
  if (!visible.length) {
    return '<section class="page-content">' + heading + controls +
      '<div class="empty-state"><span class="empty-icon">'+customerIcon("calendar")+'</span><h3>Nenhum agendamento encontrado</h3><p>Confira outros filtros ou agende um horário.</p></div></section>';
  }
  const options = new Map(changeOptions.map(row=>[row.appointment_id,row]));
  const card = item => {
    const status = STATUS_LABELS[item.status] || "Status atualizado";
    const service = item.service_name || "Serviço";
    const salon = item.salon_name || "Salão";
    const branch = item.branch_name || "";
    const professional = item.professional_name || "Profissional não informado";
    const permission=options.get(item.appointment_id);
    const id=escapeClientHtml(item.appointment_id);
    const actions=permission&&(permission.can_confirm||permission.can_cancel||permission.can_reschedule)&&Date.parse(item.starts_at)>now? '<div class="appointment-actions">'+(permission.can_confirm?'<button type="button" class="client-button compact primary" data-action="open-confirm-appointment" data-appointment-id="'+id+'">Confirmar</button>':'')+(permission.can_cancel?'<button type="button" class="text-button" data-action="open-cancel-appointment" data-appointment-id="'+id+'">Cancelar</button>':'')+(permission.can_reschedule?'<button type="button" class="client-button compact" data-action="open-reschedule-appointment" data-appointment-id="'+id+'">Reagendar</button>':'')+'</div>':'';
    return '<article class="appointment-card">' +
      '<div class="appointment-card-heading"><strong>' + escapeClientHtml(service) + '</strong><span class="tag" data-status="'+escapeClientHtml(Object.hasOwn(STATUS_LABELS,item.status)?item.status:"unknown")+'">' + escapeClientHtml(status) + '</span></div>' +
      '<p class="appointment-salon">' + escapeClientHtml(salon) + (branch ? ' · ' + escapeClientHtml(branch) : '') + '</p>' +
      '<p class="appointment-meta">' + escapeClientHtml(dateTime(item.starts_at,item.timezone)) + '</p>' +
      '<p class="appointment-meta">Com ' + escapeClientHtml(professional) + '</p>' + (item.guest_name?'<p class="appointment-meta"><strong>Para:</strong> '+escapeClientHtml(item.guest_name)+'</p><p class="client-note">Para alterar este atendimento, fale com o salão.</p>':'') +
      '<strong class="appointment-price">' + escapeClientHtml(money(item.price)) + '</strong>'+renderAppointmentDetails(item,!!focusedAppointment)+actions+(change?.appointmentId===item.appointment_id?renderChangePanel(change,item):'')+'</article>';
  };
  const cards=groupVisibleAppointments(visible).map(rows=>{
   if(!rows[0].appointment_group_id||focusedAppointment)return rows.map(card).join("");
   const first=rows[0],total=all.filter(row=>row.org_id===first.org_id&&row.appointment_group_id===first.appointment_group_id).length;
   return '<section class="appointment-group"><div class="appointment-group-heading"><strong>Agendamento conjunto</strong><small>'+rows.length+' de '+total+' serviço(s) exibido(s)</small></div>'+rows.map(card).join("")+'</section>';
  }).join("");
  return '<section class="page-content">' + heading+controls + '<div class="appointment-list">' + cards + '</div></section>';
}

/** Controles de leitura não enviam alterações ao banco. */
function renderHistoryFilters(rows,filters){
 const esc=escapeClientHtml,options=[...new Map(rows.filter(row=>salonKey(row)).map(row=>[salonKey(row),row.salon_name||"Salão"])).entries()].sort((a,b)=>a[1].localeCompare(b[1],"pt-BR"));
 const opt=(value,label,current)=>'<option value="'+esc(value)+'" '+(current===value?"selected":"")+'>'+esc(label)+'</option>';
 return '<div class="appointment-tabs" aria-label="Período dos agendamentos">'+[["upcoming","Próximos"],["history","Histórico"],["all","Todos"]].map(([id,label])=>'<button type="button" class="client-button compact '+(filters.tab===id?"primary":"")+'" aria-pressed="'+(filters.tab===id)+'" data-action="appointment-history-tab" data-tab="'+id+'">'+label+'</button>').join("")+'</div><div class="appointment-filters detail-card profile-form" data-appointment-filters><label>Salão<select name="salon">'+opt("","Todos os salões",filters.salon)+options.map(([value,label])=>opt(value,label,filters.salon)).join("")+'</select></label><label>Data<input type="date" name="date" value="'+esc(filters.date||"")+'"></label><label>Status<select name="status">'+opt("","Todos os status",filters.status)+Object.entries(STATUS_LABELS).map(([value,label])=>opt(value,label,filters.status)).join("")+'</select></label><div class="appointment-actions"><button type="button" class="client-button compact" data-action="apply-appointment-filters">Filtrar</button><button type="button" class="client-button compact" data-action="clear-appointment-filters">Limpar filtros</button></div></div>';
}
function renderAppointmentDetails(item,expanded){
 const esc=escapeClientHtml,source={customer:"Cliente",salon:"Salão",professional:"Profissional"}[item.booking_source];
 const minutes=Math.round((Date.parse(item.ends_at)-Date.parse(item.starts_at))/60000);
 return '<details class="appointment-details" '+(expanded?"open":"")+'><summary>Detalhes do atendimento</summary><dl><dt>Início</dt><dd>'+esc(dateTime(item.starts_at,item.timezone))+'</dd><dt>Término</dt><dd>'+esc(dateTime(item.ends_at,item.timezone))+'</dd><dt>Duração</dt><dd>'+esc(Number.isFinite(minutes)&&minutes>0?minutes+" min":"Não informada")+'</dd><dt>Agendado em</dt><dd>'+esc(dateTime(item.created_at,item.timezone))+'</dd><dt>Origem</dt><dd>'+esc(source||"Não informada")+'</dd>'+(item.creator_label?'<dt>Agendado por</dt><dd>'+esc(item.creator_label)+'</dd>':'')+(item.appointment_group_id?'<dt>Tipo</dt><dd>Serviço de agendamento conjunto. Alterações individuais quando permitidas.</dd>':'')+'</dl></details>';
}

/** Painel de confirmação; nunca altera dados apenas ao abrir. */
function renderChangePanel(change,item){
 const close='<button type="button" class="text-button" data-action="close-appointment-change">Voltar sem alterar</button>';
 const details='<p class="client-note">'+escapeClientHtml(item.service_name||"Serviço")+' · '+escapeClientHtml(dateTime(item.starts_at))+'</p>';
 if(change.action==="confirm")return '<section class="booking-confirm-card" aria-label="Confirmar agendamento"><h3>Confirmar sua presença?</h3>'+details+'<p>O horário e o valor permanecem os mesmos.</p><button type="button" class="client-button primary" data-action="submit-appointment-change">Confirmar presença</button>'+close+'</section>';
 if(change.action==="cancel")return '<section class="booking-confirm-card" aria-label="Confirmar cancelamento"><h3>Cancelar agendamento?</h3>'+details+'<p>Seu horário será liberado para outra cliente.</p><button type="button" class="client-button" data-action="submit-appointment-change">Confirmar cancelamento</button>'+close+'</section>';
 const slots=change.slots||[];
 const dates='<label>Nova data<input type="date" name="rescheduleDate" value="'+escapeClientHtml(change.date||"")+'"></label><button type="button" class="client-button compact" data-action="load-reschedule-slots">Buscar horários</button>';
 const formatSlot=value=>{try{return new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:change.timezone||undefined}).format(new Date(value));}catch{return dateTime(value);}};
 const choices=change.loading?'<p>Consultando horários…</p>':change.searched?(slots.length?'<div class="available-slot-list">'+slots.map((slot,index)=>'<button type="button" class="slot-option" data-action="select-reschedule-slot" data-slot-index="'+index+'" aria-pressed="'+(slot.starts_at===change.newStart)+'">'+escapeClientHtml(formatSlot(slot.starts_at))+'</button>').join("")+'</div>':'<p>Nenhum horário disponível nessa data.</p>'):'';
 const confirm=change.newStart?'<p>Confirme o novo horário: '+escapeClientHtml(formatSlot(change.newStart))+'</p><button type="button" class="client-button" data-action="submit-appointment-change">Confirmar reagendamento</button>':'';
 return '<section class="booking-confirm-card" aria-label="Reagendar atendimento"><h3>Escolher novo horário</h3>'+details+'<p>O serviço e o profissional permanecem os mesmos.</p>'+dates+choices+confirm+(change.error?'<p class="client-error-text">'+escapeClientHtml(change.error)+'</p>':'')+close+'</section>';
}
