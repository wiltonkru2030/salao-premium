/**
 * Perfil global da cliente.
 * Responsabilidade: apresentar e editar dados pessoais da identidade autenticada.
 * Ecossistema: Área da Cliente do SALÃO PREMIUM.
 * Integração: app.js envia o formulário para customerProfileService.js.
 */
import { escapeClientHtml } from "./view-utils.js";
import {customerIcon} from "./customerIcons.js";
import { formatCustomerPhoneDisplay,customerToday } from "../customer-profile-utils.js";

/**
 * Renderiza os dados pessoais e ações de conta sem tratar contato como credencial.
 * @param {object} options Perfil e sessão autenticada.
 * @returns {string} HTML seguro da tela de perfil.
 */
export function renderCustomerProfileView({profile = null, session} = {}) {
  const metadata = session?.user?.user_metadata || {};
  const name = profile?.fullName || metadata.full_name || metadata.name || "";
  const email = profile?.email || (session?.user?.app_metadata?.customer_pin_only?null:session?.user?.email) || "E-mail não informado";
  const phone = formatCustomerPhoneDisplay(profile?.phone);
  return '<section class="page-content"><div class="page-heading"><span class="eyebrow">CONTA GLOBAL</span><h1>Meu perfil</h1><p>Uma identidade para acessar diferentes salões.</p></div>' +
    '<div class="profile-card"><div class="avatar-mark">' + escapeClientHtml(name.slice(0,1).toUpperCase() || "C") + '</div><div><strong>' + escapeClientHtml(name || "Seu perfil") + '</strong><span>' + escapeClientHtml(email) + '</span></div></div>' +
    '<form class="detail-card profile-form" data-profile-form novalidate>' +
      '<label class="field-label" for="customer-profile-name">Nome completo</label><input id="customer-profile-name" name="fullName" maxlength="120" autocomplete="name" required value="' + escapeClientHtml(name) + '">' +
      '<label class="field-label" for="customer-profile-phone">WhatsApp com DDD ou DDI</label><input id="customer-profile-phone" name="phone" type="tel" data-mask="phone-international" inputmode="tel" autocomplete="tel" maxlength="32" placeholder="(67) 99999-9999" required value="' + escapeClientHtml(phone) + '">' +
      '<label class="field-label" for="customer-profile-birth">Data de nascimento</label><input id="customer-profile-birth" name="birthDate" type="date" min="1900-01-01" max="'+customerToday()+'" autocomplete="bday" required value="'+escapeClientHtml(profile?.birthDate||"")+'">'+
      '<p class="client-note">O e-mail é o contato da conta. O telefone informado não é considerado verificado até passar por confirmação própria.</p>' +
      '<button class="client-button" type="submit" data-action="save-profile">Salvar alterações</button>' +
    '</form>' +
    '<div class="settings-list"><button class="settings-row" data-action="coupon-wallet"><span><strong>Meus cupons</strong><small>Ofertas e histórico de descontos</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="favorites"><span><strong>Salões favoritos</strong><small>Encontrar novamente seus estabelecimentos</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="loyalty"><span><strong>Meu relacionamento</strong><small>Atendimentos e pagamentos em cada salão</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="notifications"><span><strong>Notificações</strong><small>Atualizações dos seus agendamentos</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="identity-links"><span><strong>Vínculos com salões</strong><small>Revisar solicitações de associação</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="security"><span><strong>Segurança da conta</strong><small>Chaves de acesso e bloqueio</small></span>'+customerIcon("arrow")+'</button><button class="settings-row" data-action="customer-settings"><span><strong>Configurações</strong><small>Preferências, localização e privacidade</small></span>'+customerIcon("arrow")+'</button>' +
    '<button class="settings-row" data-action="sign-out"><span><strong>Sair da conta</strong><small>Encerrar sua sessão neste aparelho</small></span>'+customerIcon("arrow")+'</button></div></section>';
}
