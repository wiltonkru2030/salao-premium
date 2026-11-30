/**
 * Testes do catálogo público e formulário de disponibilidade.
 * Responsabilidade: validar escape, profissionais e horários.
 */
import assert from "node:assert/strict";
import { renderSalonDetailView } from "./salonDetailView.js";

assert.ok(renderSalonDetailView({ loading: true }).includes("Carregando catálogo"));
assert.ok(renderSalonDetailView({ error: "Falha <script>" }).includes("Falha &lt;script&gt;"));
const html = renderSalonDetailView({
  salon: { display_name: "Studio" },
  catalog: [{
    service_id: "service-1", service_name: "<img src=x>", category: "Cabelo",
    duration_minutes: 60, price: 90, professional_id: "professional-1", professional_name: "Ana"
  }],
  slots: { serviceId: "service-1", items: [{starts_at:"2026-12-01T12:00:00Z",professional_name:"Ana"}] },
  couponState: {serviceId:"service-1",code:"BLACK20",preview:{code:"BLACK20",discountAmount:20,finalAmount:70}}
});
assert.ok(html.includes("&lt;img src=x&gt;"));
assert.ok(!html.includes("<img src=x>"));
assert.ok(html.includes("Qualquer profissional"));
assert.ok(html.includes('data-action="create-hold"'));
assert.ok(html.includes('data-action="validate-coupon"'));
assert.ok(html.includes("BLACK20"));
assert.ok(html.includes("70,00"));
console.log("Testes do detalhe público do salão: OK");

const {safePublicHttps,renderPublicHours,renderSalonProfileHeader}=await import("./salonProfileView.js");
assert.equal(safePublicHttps("javascript:alert(1)"),null);assert.equal(safePublicHttps("https://user:pass@example.com"),null);assert.equal(safePublicHttps("https://instagram.com.evil.test/x",{instagram:true}),null);
assert.match(renderPublicHours([{weekday:2,opens_at:"08:00:00",closes_at:"18:00:00"}]),/Terça-feira/);assert.match(renderPublicHours([]),/não informado/);
const header=renderSalonProfileHeader({salon:{display_name:"Studio",logo_url:"https://example.invalid/logo.png",cover_image_url:"https://example.invalid/capa.png",public_phone:"(67) 3333-0000",instagram_url:"https://instagram.com/studio",business_hours:[{weekday:2,opens_at:"08:00:00",closes_at:"18:00:00"}]},catalog:[{professional_id:"p",professional_name:"Ana"},{professional_id:"p",professional_name:"Ana"}]});assert.match(header,/salon-cover-image/);assert.match(header,/tel:6733330000/);assert.match(header,/Agendar horário/);assert.equal((header.match(/<strong>Ana<\/strong>/g)||[]).length,1);

const {renderGroupBooking}=await import("./groupBookingView.js");
assert.match(renderGroupBooking({available:true}),/Selecionar vários serviços/);assert.equal(renderGroupBooking({available:false}),"");
assert.match(renderGroupBooking({available:true,enabled:true,items:[{serviceName:"Corte",professionalName:"Ana",starts_at:"2026-12-01T12:00:00Z",expected_duration:30,expected_price:50}]}),/50,00/);
assert.match(renderSalonDetailView({catalog:[{service_id:"s",service_name:"Corte",price:50,duration_minutes:30,professional_id:"p",professional_name:"Ana"}],slots:{serviceId:"s",items:[{starts_at:"2026-12-01T12:00:00Z",professional_name:"Ana"}]},groupBooking:{enabled:true,available:true}}),/data-action="add-group-service"/);
