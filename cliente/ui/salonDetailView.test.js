/** Regressão de separação da vitrine e agendamento, calendário e confirmação. */
import assert from "node:assert/strict";
import {renderSalonDetailView} from "./salonDetailView.js";
import {renderCustomerBookingView} from "./customerBookingView.js";
import {bookingMonthDays,shiftBookingMonth} from "../utils/booking-calendar.js";
const row={service_id:"s",service_name:"<Corte>",category:"Cabelo",price:90,duration_minutes:60,professional_id:"p",professional_name:"Ana"};
const salon={display_name:"Studio"},catalog=[row],now=new Date(2026,11,1,10),slots={serviceId:"s",professionalId:"p",date:"2026-12-02",items:[{starts_at:"2026-12-02T14:00:00Z"}]};
const profile=renderSalonDetailView({salon,catalog});
assert.match(profile,/Agendar horário/);assert.match(profile,/&lt;Corte&gt;/);assert.doesNotMatch(profile,/data-action="create-hold"|name="date"/);
assert.match(renderSalonDetailView({error:"Falha <script>"}),/Falha &lt;script&gt;/);
assert.match(renderSalonDetailView({loading:true}),/Carregando catálogo/);
let booking=renderCustomerBookingView({salon,catalog,slots,now});
assert.match(booking,/Agendamento/);assert.match(booking,/booking-calendar-grid/);assert.match(booking,/data-action="create-hold"/);assert.doesNotMatch(booking,/booking-fixed-footer/);
booking=renderCustomerBookingView({salon,catalog,slots,now,hold:{startsAt:slots.items[0].starts_at,expiresAt:"2026-12-02T14:01:00Z",finalAmount:90}});
assert.match(booking,/booking-fixed-footer/);assert.match(booking,/Confirmar agendamento/);
assert.match(renderCustomerBookingView({salon,catalog,recipient:{kind:"guest"}}),/name="guestPhone"/);
assert.doesNotMatch(renderCustomerBookingView({salon,catalog,recipient:{kind:"guest"}}),/booking-service-grid/);
assert.equal(bookingMonthDays("2028-02","2028-02-01").days.length,29);
assert.equal(shiftBookingMonth("2026-12",1),"2027-01");
assert.equal(bookingMonthDays("2026-12","2026-12-02").days[0].past,true);
console.log("Vitrine e tela de agendamento independente: OK");
const {safePublicHttps,renderPublicHours,renderSalonProfileHeader}=await import("./salonProfileView.js");
assert.equal(safePublicHttps("javascript:alert(1)"),null);assert.equal(safePublicHttps("https://user:pass@example.com"),null);assert.equal(safePublicHttps("https://instagram.com.evil.test/x",{instagram:true}),null);
assert.match(renderPublicHours([{weekday:2,opens_at:"08:00:00",closes_at:"18:00:00"}]),/Terça-feira/);assert.match(renderPublicHours([]),/não informado/);
const header=renderSalonProfileHeader({salon:{display_name:"Studio",logo_url:"https://example.invalid/logo.png",cover_image_url:"https://example.invalid/capa.png",public_phone:"(67) 3333-0000",instagram_url:"https://instagram.com/studio",business_hours:[{weekday:2,opens_at:"08:00:00",closes_at:"18:00:00"}]},catalog:[{professional_id:"p",professional_name:"Ana"},{professional_id:"p",professional_name:"Ana"}]});assert.match(header,/salon-cover-image/);assert.match(header,/tel:6733330000/);assert.match(header,/Agendar horário/);assert.equal((header.match(/<strong>Ana<\/strong>/g)||[]).length,1);

const {renderGroupBooking}=await import("./groupBookingView.js");
assert.match(renderGroupBooking({available:true}),/Selecionar vários serviços/);assert.equal(renderGroupBooking({available:false}),"");
assert.match(renderGroupBooking({available:true,enabled:true,items:[{serviceName:"Corte",professionalName:"Ana",starts_at:"2026-12-01T12:00:00Z",expected_duration:30,expected_price:50}]}),/50,00/);

const guest=renderCustomerBookingView({salon,catalog,slots,now,recipient:{kind:"guest",ready:true,name:"<Convidada>",phone:"+5567999991234"},guestAvailable:true});
assert.match(guest,/&lt;Convidada&gt;/);assert.match(guest,/data-action="create-hold" data-slot-index="0" aria-pressed="false"/);
assert.doesNotMatch(guest,/booking-fixed-footer/);
