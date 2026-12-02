/** Recuperação por prova de alta entropia emitida na inscrição. Sem busca por telefone. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {renderPinInputs,readPinInputs} from "./customerPinInputs.js";
import {validateCustomerAccess} from "../utils/customer-pin-fields.js";
export function renderCustomerPinRecoveryView({available=false}={}){
 return '<section class="client-panel login-panel customer-entry"><div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div><h1 class="client-title">Recuperar PIN</h1><p class="client-description">Recupere sua conta existente ou autorize um novo aparelho. Use a chave de recuperação guardada no cadastro.</p><div class="client-alert" data-notice role="status" hidden></div>'+
 '<form class="customer-entry-fields" data-pin-recovery-form novalidate><label for="recover-phone">WhatsApp com DDD</label><input name="phone" id="recover-phone" type="tel" inputmode="tel" data-mask="phone-international" required autocomplete="tel">'+
 '<label for="recover-proof">Chave de recuperação</label><input id="recover-proof" name="proof" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="43" required>'+
 '<p class="customer-pin-label">Novo PIN de 6 dígitos</p>'+renderPinInputs("pin")+'<p class="customer-pin-label">Confirme o novo PIN</p>'+renderPinInputs("confirmation")+
 '<button type="submit" class="client-button primary" '+(available?"":"disabled")+'>Redefinir PIN</button></form><button type="button" class="client-button" data-action="back-to-customer-login">Voltar ao login</button><p class="client-note">Se ainda tem acesso ao aparelho anterior, entre nele e marque a opção de mostrar a chave de recuperação. Sem a chave ou outra identidade previamente verificada, não é seguro redefinir a conta. Não crie outro cadastro.</p></section>';
}
export function readCustomerPinRecovery(form){
 const input=validateCustomerAccess({phone:form.elements.phone.value,pin:readPinInputs(form,"pin")},{newPin:true});
 if(input.pin!==readPinInputs(form,"confirmation"))throw new Error("Os PINs não coincidem.");
 const proof=form.elements.proof.value.trim();if(!/^[A-Za-z0-9_-]{43}$/.test(proof))throw new Error("Confira sua chave de recuperação.");
 return {...input,proof};
}
