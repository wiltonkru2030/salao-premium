/**
 * Central de notificações internas da cliente.
 * Responsabilidade: exibir eventos de agendamento recebidos do backend.
 */
import { escapeClientHtml } from "./view-utils.js";
import { customerMessage } from "./customerFeedback.js";

/** Formata data/hora de criação da notificação para pt-BR. */
function dateLabel(value) {
  const date=new Date(value);
  return Number.isFinite(date.getTime())?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(date):"";
}

/** Renderiza notificações próprias sem simular lembretes ou mensagens externas. */
export function renderNotificationsView({items=[],loading=false,error="",pushConfigured=false,pushEnabled=false,unreadCount=null,preferences={}}={}) {
  if(loading)return '<section class="page-content"><div class="page-heading"><h1>Notificações</h1><p>Atualizações dos seus agendamentos.</p></div><div class="empty-state" role="status"><span class="spinner" aria-hidden="true"></span><p>Carregando notificações…</p></div></section>';
  if(error)return '<section class="page-content"><button class="text-button" data-action="back-profile">‹ Voltar ao perfil</button><div class="page-heading"><h1>Notificações</h1></div><div class="empty-state" role="alert"><h3>Notificações indisponíveis</h3><p>'+escapeClientHtml(customerMessage(error))+'</p><button type="button" class="client-button compact" data-action="notifications">Tentar novamente</button></div></section>';
  const unread=Number.isSafeInteger(unreadCount)?unreadCount:items.filter(item=>!item.read_at).length;
  const content=items.length?'<div class="notification-list">'+items.map(item=>
    '<article class="notification-card '+(!item.read_at?'unread':'')+'"><div class="notification-copy"><strong>'+escapeClientHtml(item.title)+'</strong><p>'+escapeClientHtml(item.body)+'</p><small>'+escapeClientHtml(dateLabel(item.created_at))+'</small></div><div class="notification-actions">'+ (item.kind==='coupon_available'?'<button type="button" class="text-button" data-action="open-customer-notification" data-notification-id="'+escapeClientHtml(item.id)+'">Ver cupom</button>':item.appointment_id?'<button type="button" class="text-button" data-action="open-customer-notification" data-notification-id="'+escapeClientHtml(item.id)+'">Ver agendamento</button>':'')+(!item.read_at?'<button class="text-button" data-action="mark-notification-read" data-notification-id="'+escapeClientHtml(item.id)+'">Marcar como lida</button>':'<span class="notification-read-label">Lida</span>')+'</div></article>'
  ).join("")+'</div>':'<div class="empty-state"><h3>Nenhuma notificação</h3><p>Quando houver atualizações nos seus agendamentos, elas aparecerão aqui.</p></div>';
  return '<section class="page-content"><button class="text-button" data-action="back-profile">‹ Voltar ao perfil</button><div class="page-heading"><h1>Notificações</h1><p>Atualizações dos seus agendamentos e ofertas autorizadas.</p></div>'+(pushConfigured?'<div class="detail-card profile-form"><strong>Notificações neste aparelho</strong><button type="button" class="client-button" data-action="'+(pushEnabled?'disable-customer-push':'enable-customer-push')+'">'+(pushEnabled?'Desativar notificações':'Ativar notificações')+'</button></div>':'')+(unread?'<button class="text-button" data-action="mark-all-notifications-read">Marcar todas como lidas</button>':'')+content+renderNotificationPreferences(preferences)+'</section>';
}

/** Preferências de recebimento; cupons e promoções reservados para futura integração. */
export function renderNotificationPreferences(preferences={}){
 const rows=[["reminders","Lembretes de atendimento","Uma hora antes do horário marcado",true],["appointmentChanges","Alterações de agendamentos","Confirmações, cancelamentos e reagendamentos",true],["coupons","Cupons","Receber avisos de cupons quando promoções estiverem ativadas",true],["promotions","Promoções","Autorizar ofertas dos salões vinculados",false]];
 return '<section class="detail-card profile-form"><h2>Preferências de notificações</h2><p class="client-note">As alterações de agendamento continuam na central interna. As preferências de envio são salvas na sua conta.</p>'+rows.map(([key,title,description,defaultValue])=>{const checked=typeof preferences[key]==="boolean"?preferences[key]:defaultValue;return '<button type="button" class="client-preference-row" data-action="toggle-notification-preference" data-preference="'+key+'" role="switch" aria-checked="'+checked+'"><span><strong>'+title+'</strong><small>'+description+'</small></span><span class="client-switch" aria-hidden="true"></span></button>';}).join("")+'</section>';
}
