/** Componente: drawer de agendamento. Responsabilidade: apresentar detalhes e ações, incluindo o formulário de edição. */
import { esc, status, initials, field } from '../../utils.js';
import { renderAppointmentForm } from './appointment-form.js';
import { state } from '../../state.js';
import { allowedAppointmentActions } from '../utils/appointment-state.js';

/**
 * Renderiza o painel lateral de detalhes do agendamento.
 * @param {object} d Agendamento selecionado e permissões de ações disponíveis.
 * @returns {string} HTML do drawer de detalhes.
 */
export function renderAppointmentDrawer(d) {
  const a=d.appointment;
  if(d.editing||!a){
    return '<div class="drawer-kicker">AGENDA · '+(a?'REAGENDAR':'NOVO AGENDAMENTO')+'</div>'+
      '<h2>'+(a?'Reagendar atendimento':'Novo agendamento')+'</h2>'+
      '<p class="drawer-description">Selecione cliente, serviço e profissional nas sugestões. Os vínculos são gravados pelos identificadores do banco.</p>'+
      renderAppointmentForm({appointment:a,date:d.date,time:d.slot,pro:d.pro});
  }
  const stateLabel=a.status||'Agendado';
  const actionButton=(label,action,kind='drawer-action')=>'<button type="button" class="'+kind+'" data-appointment-action="'+action+'">'+label+' <span>›</span></button>';
  const source=({customer:'Cliente',salon:'Salão',professional:'Profissional'})[a.booking_source]||'Origem não informada';
  const dateTime=value=>value?new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'—';
  const labels={confirm:'Confirmar',arrived:'Cliente chegou','open-order':a.service_order_id?'Abrir comanda vinculada':'Iniciar atendimento e abrir comanda',reschedule:'Reagendar',cancel:'Cancelar horário',delete:'Excluir agendamento'};
  const actions=allowedAppointmentActions(a.dbStatus,state.membership?.role).map(action=>actionButton(labels[action],action)).join('');
  const command=a.service_order_id?field('Comanda','Vinculada'):field('Comanda','Ainda não aberta');
  return '<div class="drawer-kicker">AGENDA · PROPRIEDADES</div>'+
    '<h2>Detalhes do agendamento</h2>'+
    '<div class="drawer-client"><span class="avatar">'+initials(a.name||'?')+'</span><div><b>'+esc(a.name)+'</b><small>'+esc(a.phone||'Telefone não informado')+'</small></div>'+status(stateLabel)+'</div>'+
    '<div class="drawer-section"><h3>Atendimento</h3>'+
      field('Serviço',a.service)+field('Profissional',a.professionalName||'—')+
      field('Data',a.date?new Date(a.date+'T12:00:00').toLocaleDateString('pt-BR'):'—')+
      field('Horário',a.time)+field('Duração',(a.duration||0)+' minutos')+
      field('Valor',Number(a.price||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}))+
      field('Origem',source)+field('Quem criou',a.created_by_name||'Não informado')+field('Criado em',dateTime(a.created_at))+field('Última alteração',dateTime(a.updated_at))+command+
      field('Observações',a.notes||'—')+
    '</div>'+
    '<div class="drawer-section"><h3>Ações do agendamento</h3><div class="action-grid">'+
      (actions||'<p class="muted">Nenhuma ação disponível para este status.</p>')+
    '</div></div>'+
    '<p class="demo-note">Comandas são abertas somente no atendimento. Cancelar o horário também cancela a comanda vinculada quando não houver outro agendamento ativo nela.</p>';
}
