/** Visual compacto da Área da Cliente, com os métodos de acesso publicados. */
import { renderPlatformMark } from "../../src/components/platform-mark.js";
import { escapeClientHtml } from "./view-utils.js";

function entryHeader(title, description) {
  return '<div class="client-brand customer-entry-brand">' + renderPlatformMark() +
    '<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>' +
    '<header class="entry-heading"><h1 class="client-title">' + escapeClientHtml(title) +
    '</h1><p class="client-description">' + escapeClientHtml(description) + '</p></header>';
}

function entryNotice(notice) {
  return '<div class="client-alert" data-notice role="status" ' + (notice ? "" : "hidden") + '>' + escapeClientHtml(notice) + '</div>';
}

/** Renderiza a entrada, o cadastro ou a recuperação da conta. */
export function renderLoginView(notice = "", {mode = "login"} = {}) {
  const google = '<button type="button" class="client-button primary" data-action="google">Continuar com Google</button>';
  if (mode !== "login") {
    const signup = mode === "signup";
    return '<section class="client-panel login-panel customer-entry">' +
      entryHeader(signup ? "Crie seu cadastro" : "Recupere seu acesso",
        signup ? "Confirme sua identidade com o Google para continuar o cadastro." : "Entre com a mesma conta Google que usou no seu cadastro.") +
      entryNotice(notice) + '<div class="client-actions">' + google +
      (signup ? '' : '<a class="client-button" href="https://accounts.google.com/signin/recovery">Recuperar minha conta Google</a>') +
      '</div><a class="entry-return" href="/cliente/">Voltar ao login</a></section>';
  }

  return '<section class="client-panel login-panel customer-entry customer-login">' +
    entryHeader("Entre na sua conta", "Agende serviços e acompanhe seus horários em um só lugar.") +
    entryNotice(notice) +
    '<div class="client-actions">' + google +
    '<button type="button" class="client-button" data-action="passkey">Entrar com chave de acesso</button></div>' +
    '<div class="entry-separator"><span>Primeiro acesso?</span></div>' +
    '<button type="button" class="client-button entry-signup" data-action="create-customer-account">Criar cadastro</button>' +
    '<a class="entry-return" href="/cliente/redefinir-senha">Recuperar acesso</a></section>';
}

/** Oferece nova verificação antes de abrir qualquer página privada. */
export function renderCustomerSessionRetryView(message) {
  return '<section class="client-panel login-panel customer-entry">' +
    entryHeader("Verificar sua conta", "Confirme a conexão para continuar.") +
    '<p class="client-alert error" role="alert" data-notice>' + escapeClientHtml(message) + '</p>' +
    '<div class="client-actions"><button type="button" class="client-button primary" data-action="retry-customer-session">Tentar novamente</button>' +
    '<button type="button" class="client-button" data-action="sign-out">Sair da conta</button></div></section>';
}
