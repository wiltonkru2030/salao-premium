/** Entrada compacta, com opções legadas preservadas em área secundária. */
import {renderPinInputs} from "./customerPinInputs.js";
import {escapeClientHtml} from "./view-utils.js";
import {entryHeader} from "./customerEntryParts.js";
export function renderLoginView(notice="",{pinAvailable=false}={}){
 return '<section class="client-panel login-panel customer-entry customer-login">'+entryHeader("Login","Entre com seu WhatsApp e PIN.")+
 '<div class="client-alert error" data-notice role="status" '+(notice?"":"hidden")+'>'+escapeClientHtml(notice)+'</div>'+
 '<form class="customer-entry-fields" data-pin-login-form novalidate aria-describedby="customer-pin-status">'+
 '<div class="entry-field"><label for="customer-entry-phone">WhatsApp com DDD</label><input id="customer-entry-phone" name="phone" type="tel" inputmode="tel" data-mask="phone-international" autocomplete="tel" placeholder="(67) 99999-9999" required></div>'+
 '<div class="entry-pin"><p class="customer-pin-label" data-pin-login-label>PIN de 4 dígitos</p>'+renderPinInputs("pin",{allowLegacy:true})+'</div>'+
 (pinAvailable?'<div class="entry-inline-actions"><button type="button" class="entry-link" data-action="recover-customer-pin">Esqueci meu PIN</button></div>':'')+
 '<p id="customer-pin-status" class="client-note">'+(pinAvailable?"Novo aparelho? Use Esqueci meu PIN para recuperar o acesso com um método de recuperação disponível.":"O acesso por PIN ainda não está disponível neste ambiente. Você pode tentar entrar pelo Google.")+'</p>'+
 '<button type="submit" class="client-button primary" '+(pinAvailable?"":"disabled")+'>Entrar</button>'+
 (pinAvailable?'<details class="entry-legacy"><summary>Outras opções de acesso</summary><label class="customer-legacy-pin"><input type="checkbox" data-pin-legacy> Meu PIN anterior tem 6 dígitos</label><label class="customer-legacy-pin"><input type="checkbox" name="showRecovery"> Mostrar chave de recuperação após entrar</label></details>':'')+'</form>'+
 '<div class="customer-entry-divider"><span>ou</span></div><div class="client-actions">'+
 '<button type="button" class="client-button customer-create-account" data-action="create-customer-account">Criar cadastro</button>'+
 '<button type="button" class="client-button" data-action="google"><span aria-hidden="true" class="customer-google-mark">G</span>Continuar com Google</button></div>'+
 '<div class="client-foot">Seu momento de cuidado</div></section>';
}
export function renderCustomerSessionRetryView(message){return '<section class="client-panel login-panel customer-entry">'+entryHeader("Verificar sua conta","Confirme a conexão para continuar.")+'<p class="client-alert error" role="alert" data-notice>'+escapeClientHtml(message)+'</p><div class="client-actions"><button class="client-button primary" data-action="retry-customer-session">Tentar novamente</button><button class="client-button" data-action="sign-out">Sair da conta</button></div></section>';}
