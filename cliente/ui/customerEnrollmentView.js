/** Cadastro com dados pessoais, confirmação do WhatsApp e definição do PIN. */
import {customerToday} from "../customer-profile-utils.js";
import {renderPinInputs,readPinInputs} from "./customerPinInputs.js";
import {validateCustomerEnrollment} from "../utils/customer-pin-fields.js";
import {entryHeader,otpFields} from "./customerEntryParts.js";
export function renderCustomerEnrollmentView({available=false,otp=false,saveRecoveryKey=false}={}){
 return '<section class="client-panel login-panel customer-entry">'+entryHeader("Criar cadastro","Crie sua conta para agendar seus cuidados.")+
 '<div class="client-alert" data-notice role="status" hidden></div>'+
 '<form class="customer-entry-fields" data-enrollment-form novalidate><div class="entry-group"><span class="entry-kicker">Seus dados</span>'+
 '<div class="entry-field"><label for="enroll-name">Nome completo</label><input id="enroll-name" name="fullName" autocomplete="name" required maxlength="120" placeholder="Seu nome"></div>'+
 '<div class="entry-field"><label for="enroll-phone">WhatsApp com DDD</label><input id="enroll-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" data-mask="phone-international" maxlength="32" required placeholder="(67) 99999-9999"></div>'+
 '<div class="entry-field"><label for="enroll-birth">Data de nascimento</label><input id="enroll-birth" name="birthDate" type="date" autocomplete="bday" min="1900-01-01" max="'+customerToday()+'" required></div></div>'+
 (otp?otpFields("enroll"):"")+
 '<div class="entry-group" data-otp-protected '+(otp?"hidden":"")+'><span class="entry-kicker">Segurança da conta</span><p class="customer-pin-label">Crie seu PIN de 6 dígitos</p>'+renderPinInputs("pin")+
 '<p class="customer-pin-label">Confirme seu PIN</p>'+renderPinInputs("confirmation")+
 (saveRecoveryKey?'<p class="client-note">Ao finalizar, guarde sua chave de recuperação. Ela poderá ser solicitada junto ao código do WhatsApp na primeira redefinição do PIN.</p>':"")+
 '<button class="client-button primary" type="submit" '+(available?"":"disabled")+'>Criar cadastro</button></div>'+
 (available?"":'<p class="client-note">Cadastro por PIN em implantação.</p>')+'</form><div class="customer-entry-divider"><span>ou</span></div><button type="button" class="client-button" data-action="google"><span class="customer-google-mark" aria-hidden="true">G</span>Cadastrar com Google</button><button type="button" class="entry-link" data-action="back-to-customer-login">Já tenho conta · Entrar</button></section>';
}
export function readCustomerEnrollment(form){
 const confirmation=readPinInputs(form,"confirmation");
 return {...validateCustomerEnrollment({fullName:form.elements.fullName.value,phone:form.elements.phone.value,birthDate:form.elements.birthDate.value,pin:readPinInputs(form,"pin"),confirmation}),confirmation,...(form.elements.code?{code:form.elements.code.value.trim(),challenge:form.elements.challenge.value}:{})};
}
