/** Cadastro após prova de identidade: não guarda contato ou nascimento no armazenamento local. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {escapeClientHtml as esc} from "./view-utils.js";
import {formatCustomerPhoneDisplay,customerToday} from "../customer-profile-utils.js";
export function renderCustomerRegistrationView({profile=null}={}){
 if(!profile)return '<section class="client-panel login-panel customer-entry"><h1>Preparar seu cadastro</h1><div data-notice class="client-alert" role="status">Não foi possível consultar seus dados. Tente novamente.</div><div class="client-actions"><button type="button" class="client-button primary" data-action="retry-customer-registration">Tentar novamente</button><button type="button" class="client-button" data-action="sign-out">Sair da conta</button></div></section>';
 const name=profile.fullName==="Cliente"?"":profile.fullName||"";
 return '<section class="client-panel login-panel customer-entry"><div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div><h1 class="client-title">Criar cadastro</h1><p class="client-description">Complete seus dados para acessar os salões com uma única conta.</p><div data-notice class="client-alert" role="status" hidden></div>'+
 '<form class="detail-card profile-form" data-profile-form data-registration-form novalidate><label class="field-label" for="registration-name">Nome completo</label><input id="registration-name" name="fullName" autocomplete="name" maxlength="120" required value="'+esc(name)+'">'+
 '<label class="field-label" for="registration-phone">WhatsApp com DDD</label><input id="registration-phone" name="phone" type="tel" inputmode="tel" data-mask="phone-international" autocomplete="tel" maxlength="32" placeholder="(67) 99999-9999" required value="'+esc(formatCustomerPhoneDisplay(profile.phone))+'">'+
 '<label class="field-label" for="registration-birth">Data de nascimento</label><input id="registration-birth" name="birthDate" type="date" autocomplete="bday" min="1900-01-01" max="'+customerToday()+'" required value="'+esc(profile.birthDate||"")+'">'+
 '<p class="client-note">O WhatsApp é um contato informado por você, não uma verificação de identidade. Sua data de nascimento fica no seu perfil privado.</p><button class="client-button primary" type="submit" data-action="save-profile">Concluir cadastro</button></form><button type="button" class="client-button registration-exit" data-action="sign-out">Sair da conta</button></section>';
}
