/** Cadastro de entrada por PIN, reservado ao fluxo de ativação em desenvolvimento. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {customerToday} from "../customer-profile-utils.js";
import {renderPinInputs,readPinInputs} from "./customerPinInputs.js";
import {validateCustomerEnrollment} from "../utils/customer-pin-fields.js";

/** O chamador habilita o envio somente quando o serviço real estiver integrado. */
export function renderCustomerEnrollmentView({available=false,otp=false}={}){
 return '<section class="client-panel login-panel customer-entry"><div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>'+
 '<h1 class="client-title">Criar cadastro</h1><p class="client-description">Preencha seus dados para começar.</p>'+
 '<div class="client-alert" data-notice role="status" hidden></div>'+
 '<form class="customer-entry-fields" data-enrollment-form novalidate><label for="enroll-name">Nome completo</label><input id="enroll-name" name="fullName" autocomplete="name" required maxlength="120">'+
 '<label for="enroll-phone">WhatsApp com DDD</label><input id="enroll-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" data-mask="phone-international" maxlength="32" required placeholder="(67) 99999-9999">'+
 (otp?'<button type="button" class="client-button" data-action="customer-wa-send-enroll">Enviar código pelo WhatsApp</button><label for="enroll-code">Código recebido</label><input id="enroll-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required><input type="hidden" name="challenge">':'')+
 '<label for="enroll-birth">Data de nascimento</label><input id="enroll-birth" name="birthDate" type="date" autocomplete="bday" min="1900-01-01" max="'+customerToday()+'" required>'+
 '<p class="customer-pin-label">Crie seu PIN de 6 dígitos</p>'+renderPinInputs("pin")+
 '<p class="customer-pin-label">Confirme seu PIN</p>'+renderPinInputs("confirmation")+
 '<button class="client-button primary" type="submit" '+(available?"":"disabled")+'>Criar cadastro</button>'+
 (available?"":'<p class="client-note">Cadastro por PIN em implantação.</p>')+'</form><button type="button" class="client-button" data-action="google">Cadastrar com Google</button><button type="button" class="client-button" data-action="back-to-customer-login">Voltar ao login</button></section>';
}

/** Entrega dados normalizados somente ao serviço confiável, nunca ao localStorage. */
export function readCustomerEnrollment(form){
 const confirmation=readPinInputs(form,"confirmation");
 return {...validateCustomerEnrollment({fullName:form.elements.fullName.value,phone:form.elements.phone.value,birthDate:form.elements.birthDate.value,pin:readPinInputs(form,"pin"),confirmation}),confirmation,...(form.elements.code?{code:form.elements.code.value.trim(),challenge:form.elements.challenge.value}: {})};
}
