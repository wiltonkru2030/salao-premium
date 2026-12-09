/** Recuperação OTP, com alternativa para contas anteriores à confirmação WhatsApp. */
import {renderPinInputs,readPinInputs} from "./customerPinInputs.js";
import {validateCustomerAccess} from "../utils/customer-pin-fields.js";
import {entryHeader,otpFields} from "./customerEntryParts.js";
export function renderCustomerPinRecoveryView({available=false,otp=false,recoveryKeyRequiredForUnverified=false}={}){
 return '<section class="client-panel login-panel customer-entry">'+entryHeader("Recuperar PIN",otp?"Confirme seu WhatsApp para definir um novo PIN.":"Informe a chave que você guardou ao criar sua conta ou recuperar seu acesso.")+'<div class="client-alert" data-notice role="status" hidden></div>'+
 '<form class="customer-entry-fields" data-pin-recovery-form novalidate><div class="entry-field"><label for="recover-phone">WhatsApp com DDD</label><input name="phone" id="recover-phone" type="tel" inputmode="tel" data-mask="phone-international" required autocomplete="tel" placeholder="(67) 99999-9999"></div>'+
 (otp?(recoveryKeyRequiredForUnverified?'<div class="entry-field"><label for="recover-proof">Chave de recuperação (se ainda não confirmou o WhatsApp)</label><input id="recover-proof" name="proof" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="43"><p class="client-note">Se o número ainda não foi verificado, informe a chave guardada no cadastro antes de solicitar o código.</p></div>':"")+otpFields("recover"):'<div class="entry-field"><label for="recover-proof">Chave de recuperação</label><input id="recover-proof" name="proof" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="43" required></div>')+
 '<div class="entry-group" data-otp-protected '+(otp?"hidden":"")+'><span class="entry-kicker">Novo acesso</span><p class="customer-pin-label">Novo PIN de 6 dígitos</p>'+renderPinInputs("pin")+'<p class="customer-pin-label">Confirme o novo PIN</p>'+renderPinInputs("confirmation")+
 '<button type="submit" class="client-button primary" '+(available?"":"disabled")+'>Redefinir PIN</button></div></form>'+
 (otp?'<button type="button" class="entry-link" data-action="recover-customer-pin-key">Usar chave de recuperação</button>':'')+'<button type="button" class="entry-link" data-action="back-to-customer-login">Voltar ao login</button><p class="client-note">'+(otp?(recoveryKeyRequiredForUnverified?"Na primeira redefinição de uma conta sem confirmação do número, a chave de recuperação também será necessária.":"A recuperação pelo WhatsApp exige uma conta com número previamente confirmado."):"A chave permite recuperar o acesso sem código por WhatsApp. Se não tiver a chave, use outro método já vinculado à mesma conta ou procure o salão para orientação.")+'</p></section>';
}
export function readCustomerPinRecovery(form){
 const input=validateCustomerAccess({phone:form.elements.phone.value,pin:readPinInputs(form,"pin")},{newPin:true});
 if(input.pin!==readPinInputs(form,"confirmation"))throw new Error("Os PINs não coincidem.");
 if(form.elements.code){const proof=form.elements.proof?.value.trim();if(proof&&!/^[A-Za-z0-9_-]{43}$/.test(proof))throw new Error("Confira sua chave de recuperação.");return {...input,code:form.elements.code.value.trim(),challenge:form.elements.challenge.value,...(proof?{proof}:{})};}
 const proof=form.elements.proof.value.trim();if(!/^[A-Za-z0-9_-]{43}$/.test(proof))throw new Error("Confira sua chave de recuperação.");
 return {...input,proof};
}
