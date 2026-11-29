/** Detalhe de oferta revalidado pelo servidor. Não reserva nem garante o desconto. */
import {escapeClientHtml as esc} from "./view-utils.js";
const brl=value=>Number.isFinite(Number(value))?Number(value).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"Não informado";
export function renderNotifiedCouponView(coupon){
 const back='<button type="button" class="text-button" data-action="notifications">‹ Voltar às notificações</button>';
 if(!coupon)return '<section class="page-content">'+back+'<div class="empty-state"><h2>Este cupom não está mais disponível</h2><p>Confira outras ofertas ou consulte o salão.</p></div></section>';
 const date=new Date(coupon.ends_at),valid=Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"Não informada";
 const discount=coupon.discount_type==="percent"?esc(Number(coupon.discount_value).toLocaleString("pt-BR")+"%"):esc(brl(coupon.discount_value));
 return '<section class="page-content">'+back+'<div class="page-heading"><h1>'+esc(coupon.title||"Cupom")+'</h1><p>'+esc(coupon.salon_name||"Salão")+'</p></div><div class="detail-card profile-form"><strong>'+discount+' de desconto</strong><label class="field-label" for="notified-coupon-code">Código do cupom</label><input id="notified-coupon-code" readonly value="'+esc(coupon.code||"")+'"><p>'+esc(coupon.description||"")+'</p><p>Validade: '+esc(valid)+'</p><p>Unidade: '+esc(coupon.branch_name||"Unidades publicadas do salão")+'</p><p>Serviços: '+esc(Array.isArray(coupon.services)&&coupon.services.length?coupon.services.join(", "):"Consulte os serviços elegíveis")+'</p><p>Valor mínimo: '+esc(brl(coupon.minimum_amount||0))+'</p>'+(coupon.max_discount_amount?'<p>Desconto máximo: '+esc(brl(coupon.max_discount_amount))+'</p>':'')+'<p class="client-note">Informe o código ao agendar. A disponibilidade e o desconto serão confirmados na reserva.</p></div></section>';
}
