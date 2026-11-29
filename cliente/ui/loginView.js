/**
 * Tela de entrada da cliente.
 * Responsabilidade: apresentar os provedores de autenticação habilitados sem solicitar PIN inseguro.
 */
import { renderPlatformMark } from "../../src/components/platform-mark.js";
import { escapeClientHtml } from "./view-utils.js";
export function renderLoginView(notice = "") {
  return '<section class="client-panel login-panel">' +
    '<div class="client-brand">' + renderPlatformMark() + '<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>' +
    '<span class="eyebrow">SEU MOMENTO, DO SEU JEITO</span>' +
    '<h1 class="client-title">Encontre seu próximo momento de cuidado.</h1>' +
    '<p class="client-description">Uma única conta para descobrir salões, acompanhar seus horários e cuidar da sua rotina.</p>' +
    '<div class="client-alert" data-notice role="status" ' + (notice ? "" : "hidden") + '>' + escapeClientHtml(notice) + '</div>' +
    '<div class="client-actions"><button class="client-button primary" data-action="google">Continuar com Google</button><button class="client-button" data-action="passkey">Entrar com chave de acesso</button><button class="client-button" data-action="create-customer-account">Criar cadastro</button></div><p class="client-note">No primeiro acesso, confirme sua identidade com Google e preencha nome, WhatsApp e data de nascimento.</p>' +
    '<details class="client-note"><summary>Não consigo entrar</summary><p>Use a mesma conta Google do seu cadastro para recuperar o acesso. Se perdeu o aparelho, recupere a conta Google primeiro. Não crie outra conta só porque perdeu a chave de acesso.</p><button type="button" class="client-button" data-action="google">Recuperar acesso com Google</button></details>' +
    '<p class="client-note">Sua conta é global. Seus agendamentos e dados de cada salão permanecem separados e protegidos.</p>' +
    '<div class="client-foot">SALÃO PREMIUM · Acesso simples e protegido</div></section>';
}

/** Tela de recuperação temporária: não mostra dados privados antes de verificar a sessão. */
export function renderCustomerSessionRetryView(message){return '<section class="client-panel login-panel"><div class="client-brand">'+renderPlatformMark()+'<strong>SALÃO PREMIUM</strong></div><h1>Verificar sua conta</h1><p role="alert" data-notice>'+escapeClientHtml(message)+'</p><div class="client-actions"><button class="client-button primary" data-action="retry-customer-session">Tentar novamente</button><button class="client-button" data-action="sign-out">Sair da conta</button></div></section>';}
