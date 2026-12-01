/** Entrada mobile-first. A autenticação por PIN permanece indisponível até a integração segura do servidor. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {escapeClientHtml} from "./view-utils.js";

/** Layout aprovado: WhatsApp e quatro posições de PIN antes da alternativa Google. */
export function renderLoginView(notice=""){
 const slots=Array.from({length:4},()=>'<span class="customer-pin-slot" aria-hidden="true">–</span>').join("");
 return '<section class="client-panel login-panel customer-entry">'+
 '<div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>'+
 '<h1 class="client-title">Login</h1><p class="client-description">Acesse sua conta</p>'+
 '<div class="client-alert" data-notice role="status" '+(notice?"":"hidden")+'>'+escapeClientHtml(notice)+'</div>'+
 '<div class="customer-entry-fields" aria-describedby="customer-pin-status">'+
 '<label for="customer-entry-phone">WhatsApp com DDD</label><input id="customer-entry-phone" type="tel" placeholder="(67) 99999-9999" disabled>'+
 '<p class="customer-pin-label">Digite seu PIN de 4 dígitos</p><div class="customer-pin-slots" role="img" aria-label="Quatro posições do PIN">'+slots+'</div>'+
 '<p id="customer-pin-status" class="client-note">Acesso por PIN em implantação. Por enquanto, utilize a opção Google.</p>'+
 '<button type="button" class="client-button primary" disabled>Entrar</button></div>'+
 '<div class="customer-entry-divider"><span>ou</span></div>'+
 '<div class="client-actions"><button type="button" class="client-button" data-action="google"><span aria-hidden="true" class="customer-google-mark">G</span>Continuar com Google</button>'+
 '<button type="button" class="client-button customer-create-account" data-action="create-customer-account">Criar cadastro</button></div>'+
 '<details class="client-note"><summary>Não consigo entrar</summary><p>Use a conta Google já vinculada ao seu cadastro. A recuperação de PIN estará disponível após sua implantação.</p></details>'+
 '<div class="client-foot">SALÃO PREMIUM · Área da Cliente</div></section>';
}

/** Tela de recuperação temporária: não mostra dados privados antes de verificar a sessão. */
export function renderCustomerSessionRetryView(message){return '<section class="client-panel login-panel"><div class="client-brand">'+renderPlatformMark()+'<strong>SALÃO PREMIUM</strong></div><h1>Verificar sua conta</h1><p role="alert" data-notice>'+escapeClientHtml(message)+'</p><div class="client-actions"><button class="client-button primary" data-action="retry-customer-session">Tentar novamente</button><button class="client-button" data-action="sign-out">Sair da conta</button></div></section>';}
