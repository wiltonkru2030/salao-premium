/** Elementos compartilhados das telas de acesso: somente apresentação. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
import {escapeClientHtml as esc} from "./view-utils.js";
export function entryHeader(title,description){
 return '<div class="client-brand customer-entry-brand">'+renderPlatformMark()+'<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div><header class="entry-heading"><h1 class="client-title">'+esc(title)+'</h1><p class="client-description">'+esc(description)+'</p></header>';
}
export function otpFields(purpose){
 const id=purpose==="recover"?"recover":"enroll";
 return '<section class="entry-otp" data-otp-panel><span class="entry-kicker">Confirmação pelo WhatsApp</span><p class="entry-otp-help">Receba um código de seis dígitos pelo WhatsApp. Ele vale por 10 minutos. Nunca compartilhe esse código.</p><button type="button" class="client-button" data-otp-send data-action="customer-wa-send-'+id+'">Enviar código pelo WhatsApp</button><p class="entry-otp-time" data-otp-wait aria-live="off" hidden></p><p class="entry-otp-time" data-otp-expired hidden>Código expirado. Solicite outro quando o contador liberar.</p><div class="entry-field" data-otp-code-group hidden><label for="'+id+'-code">Código recebido</label><input class="entry-otp-code" id="'+id+'-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required placeholder="000000"><p class="entry-otp-time" data-otp-validity></p></div><input type="hidden" name="challenge"></section>';
}
