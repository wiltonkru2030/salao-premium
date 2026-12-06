/** Visual compacto da Área da Cliente, com os métodos de acesso publicados. */
import { renderPlatformMark } from "../../src/components/platform-mark.js";
import { escapeClientHtml } from "./view-utils.js";
import {renderPinInputs} from "./customerPinInputs.js";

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
export function renderLoginView(notice = "", {mode = "login", pinAvailable = false, legacyLogin = false} = {}) {
  // Não altera as rotas públicas atuais quando PIN não estiver homologado.
  if (mode === "login" && pinAvailable) return renderEnabledPinLogin(notice,legacyLogin);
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

  const slots = Array.from({length: 6}, () => '<span class="customer-pin-slot"></span>').join("");
  return '<section class="client-panel login-panel customer-entry customer-login">' +
    entryHeader("Login", "Entre com seu WhatsApp e PIN ou continue com Google.") +
    entryNotice(notice) +
    '<fieldset class="customer-entry-fields" disabled aria-describedby="customer-pin-status">' +
      '<div class="entry-field"><label for="customer-entry-phone">WhatsApp com DDD</label><input id="customer-entry-phone" type="tel" placeholder="(67) 99999-9999"></div>' +
      '<div class="entry-pin"><p class="customer-pin-label">PIN de 6 dígitos</p><div class="customer-pin-slots" aria-hidden="true">' + slots + '</div></div>' +
      '<p id="customer-pin-status" class="client-note">O acesso por WhatsApp e PIN está em homologação. Nesta versão, continue com o Google ou com sua chave de acesso.</p>' +
      '<button type="button" class="client-button primary" disabled>Entrar</button>' +
    '</fieldset>' +
    '<div class="entry-separator customer-entry-divider"><span>ou</span></div>' +
    '<div class="client-actions">' +
      '<button type="button" class="client-button entry-signup customer-create-account" data-action="create-customer-account">Criar cadastro</button>' +
      '<button type="button" class="client-button" data-action="google"><span class="customer-google-mark" aria-hidden="true">G</span>Continuar com Google</button>' +
    '</div>' +
    '<details class="entry-legacy"><summary>Outras opções de acesso</summary><div class="client-actions">' +
      '<button type="button" class="client-button" data-action="passkey">Entrar com chave de acesso</button>' +
      '<a class="entry-return" href="/cliente/redefinir-senha">Recuperar acesso</a>' +
    '</div></details><div class="client-foot">Seu momento de cuidado</div></section>';
}

function renderEnabledPinLogin(notice,legacyLogin){
 const pinAvailable=true;
 return '<section class="client-panel login-panel customer-entry customer-login">'+entryHeader("Login","Entre com seu WhatsApp e PIN.")+
 '<div class="client-alert error" data-notice role="status" '+(notice?"":"hidden")+'>'+escapeClientHtml(notice)+'</div>'+
 '<form class="customer-entry-fields" data-pin-login-form novalidate aria-describedby="customer-pin-status">'+
 '<div class="entry-field"><label for="customer-entry-phone">WhatsApp com DDD</label><input id="customer-entry-phone" name="phone" type="tel" inputmode="tel" data-mask="phone-international" autocomplete="tel" placeholder="(67) 99999-9999" required></div>'+
 '<div class="entry-pin"><p class="customer-pin-label">PIN de 6 dígitos</p>'+renderPinInputs("pin")+'</div>'+
 (pinAvailable?'<div class="entry-inline-actions"><button type="button" class="entry-link" data-action="recover-customer-pin">Esqueci meu PIN</button></div>':'')+
 '<p id="customer-pin-status" class="client-note">'+(pinAvailable?"Novo aparelho? Use Esqueci meu PIN para recuperar o acesso com um método de recuperação disponível.":"O acesso por PIN ainda não está disponível neste ambiente. Você pode tentar entrar pelo Google.")+'</p>'+
 '<button type="submit" class="client-button primary" '+(pinAvailable?"":"disabled")+'>Entrar</button>'+
 (pinAvailable?'<details class="entry-legacy"><summary>Outras opções de acesso</summary>'+(legacyLogin?'<label class="customer-legacy-pin"><input type="checkbox" data-pin-legacy> Meu PIN antigo tem 4 dígitos</label>':'')+'<label class="customer-legacy-pin"><input type="checkbox" name="showRecovery"> Mostrar chave de recuperação após entrar</label><button type="button" class="entry-link" data-action="recover-customer-pin-key">Usar minha chave de recuperação</button></details>':'')+'</form>'+
 '<div class="customer-entry-divider"><span>ou</span></div><div class="client-actions">'+
 '<button type="button" class="client-button customer-create-account" data-action="create-customer-account">Criar cadastro</button>'+
 '<button type="button" class="client-button" data-action="google"><span aria-hidden="true" class="customer-google-mark">G</span>Continuar com Google</button></div>'+
 '<details class="entry-legacy"><summary>Mais opções de acesso</summary><div class="client-actions"><button type="button" class="client-button" data-action="passkey">Entrar com chave de acesso</button><a class="entry-return" href="/cliente/redefinir-senha">Recuperar acesso pelo Google</a></div></details><div class="client-foot">Seu momento de cuidado</div></section>';
}

/** Oferece nova verificação antes de abrir qualquer página privada. */
export function renderCustomerSessionRetryView(message) {
  return '<section class="client-panel login-panel customer-entry">' +
    entryHeader("Verificar sua conta", "Confirme a conexão para continuar.") +
    '<p class="client-alert error" role="alert" data-notice>' + escapeClientHtml(message) + '</p>' +
    '<div class="client-actions"><button type="button" class="client-button primary" data-action="retry-customer-session">Tentar novamente</button>' +
    '<button type="button" class="client-button" data-action="sign-out">Sair da conta</button></div></section>';
}
