/**
 * Tela de entrada da cliente.
 * Responsabilidade: apresentar os provedores de autenticação habilitados sem solicitar PIN inseguro.
 */
import { renderPlatformMark } from "../../src/components/platform-mark.js";
import { escapeClientHtml } from "./view-utils.js";
export function renderLoginView(notice = "", {mode = "login"} = {}) {
  if (mode !== "login") {
    const signup = mode === "signup";
    return '<section class="client-panel login-panel"><div class="client-brand">' + renderPlatformMark() + '<strong>SALÃO PREMIUM</strong></div>' +
      '<h1 class="client-title">' + (signup ? 'Crie seu cadastro' : 'Recupere seu acesso') + '</h1>' +
      '<p class="client-description">' + (signup ? 'Confirme sua identidade com o Google. Em seguida, informe seu nome, WhatsApp e data de nascimento.' : 'Entre com a mesma conta Google que usou no cadastro. Se esqueceu a senha do Google, recupere sua conta pelo link abaixo.') + '</p>' +
      '<div class="client-alert" data-notice role="status" ' + (notice ? "" : "hidden") + '>' + escapeClientHtml(notice) + '</div>' +
      '<div class="client-actions"><button type="button" class="client-button primary" data-action="google">Continuar com Google</button>' +
      (signup ? '' : '<a class="client-button" href="https://accounts.google.com/signin/recovery">Recuperar minha conta Google</a>') +
      '<a class="client-button" href="/cliente/">Voltar ao login</a></div></section>';
  }
  return '<section class="client-panel login-panel">' +
    '<div class="client-brand">' + renderPlatformMark() + '<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>' +
    '<span class="eyebrow">SEU MOMENTO, DO SEU JEITO</span>' +
    '<h1 class="client-title">Encontre seu próximo momento de cuidado.</h1>' +
    '<p class="client-description">Uma única conta para descobrir salões, acompanhar seus horários e cuidar da sua rotina.</p>' +
    '<div class="client-alert" data-notice role="status" ' + (notice ? "" : "hidden") + '>' + escapeClientHtml(notice) + '</div>' +
    '<div class="client-actions"><button class="client-button primary" data-action="google">Continuar com Google</button><button class="client-button" data-action="passkey">Entrar com chave de acesso</button><button class="client-button" data-action="create-customer-account">Criar cadastro</button></div><p class="client-note">No primeiro acesso, confirme sua identidade com Google e preencha nome, WhatsApp e data de nascimento.</p>' +
    '<p class="client-note"><a href="/cliente/redefinir-senha">Recuperar acesso</a></p>' +
    '<p class="client-note">Sua conta é global. Seus agendamentos e dados de cada salão permanecem separados e protegidos.</p>' +
    '<div class="client-foot">SALÃO PREMIUM · Acesso simples e protegido</div></section>';
}

/** Tela de recuperação temporária: não mostra dados privados antes de verificar a sessão. */
export function renderCustomerSessionRetryView(message){return '<section class="client-panel login-panel"><div class="client-brand">'+renderPlatformMark()+'<strong>SALÃO PREMIUM</strong></div><h1>Verificar sua conta</h1><p role="alert" data-notice>'+escapeClientHtml(message)+'</p><div class="client-actions"><button class="client-button primary" data-action="retry-customer-session">Tentar novamente</button><button class="client-button" data-action="sign-out">Sair da conta</button></div></section>';}
