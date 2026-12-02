/** Recuperação por prova de alta entropia emitida na inscrição. Sem busca por telefone. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {renderPinInputs,readPinInputs} from "./customerPinInputs.js";
import {validateCustomerAccess} from "../utils/customer-pin-fields.js";
export function renderCustomerPinRecoveryView({available=false,otp=false}={}){
 return '<section class="client-panel login-panel customer-entry"><div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div><h1 class="client-title">Recuperar PIN</h1><p class="client-description">Recupere sua conta existente ou autorize um novo aparelho.</p><div class="client-alert" data-notice role="status" hidden></div>'+
 '<form class="customer-entry-fields" data-pin-recovery-form novalidate><label for="recover-phone">WhatsApp com DDD</label><input name="phone" id="recover-phone" type="tel" inputmode="tel" data-mask="phone-international" required autocomplete="tel">'+
 (otp?'<button type="button" class="client-button" data-action="customer-wa-send-recover">Enviar código pelo WhatsApp</button><label for="recover-code">Código recebido</label><input id="recover-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"><input type="hidden" name="challenge">':'<label for="recover-proof">Chave de recuperação</label><input id="recover-proof" name="proof" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="43" required>')+
 '<p class="customer-pin-label">Novo PIN de 6 dígitos</p>'+renderPinInputs("pin")+'<p class="customer-pin-label">Confirme o novo PIN</p>'+renderPinInputs("confirmation")+
 '<button type="submit" class="client-button primary" '+(available?"":"disabled")+'>Redefinir PIN</button></form>'+ (otp?'<button type="button" class="client-button" data-action="recover-customer-pin-key">Usar chave antiga</button>':'') +'<button type="button" class="client-button" data-action="back-to-customer-login">Voltar ao login</button><p class="client-note">O código só recupera contas com WhatsApp previamente confirmado. Cadastros antigos sem confirmação podem usar a chave anterior. Não crie outro cadastro.</p></section>';
}
export function readCustomerPinRecovery(form){
 const input=validateCustomerAccess({phone:form.elements.phone.value,pin:readPinInputs(form,"pin")},{newPin:true});
 if(input.pin!==readPinInputs(form,"confirmation"))throw new Error("Os PINs não coincidem.");
 if(form.elements.code)return {...input,code:form.elements.code.value.trim(),challenge:form.elements.challenge.value};
 const proof=form.elements.proof.value.trim();if(!/^[A-Za-z0-9_-]{43}$/.test(proof))throw new Error("Confira sua chave de recuperação.");
 return {...input,proof};
}
