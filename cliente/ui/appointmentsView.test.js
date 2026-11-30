/**
 * Testes de renderização da tela de agendamentos da cliente.
 * Responsabilidade: verificar estados e escape de conteúdo retornado pelo backend.
 */
import assert from "node:assert/strict";
import { renderAppointmentsView } from "./appointmentsView.js";

assert.ok(renderAppointmentsView({ loading: true }).includes("Carregando seus agendamentos"));
assert.ok(renderAppointmentsView({ appointments: [] }).includes("Nenhum agendamento encontrado"));
assert.ok(renderAppointmentsView({ error: "Falha <script>" }).includes("Falha &lt;script&gt;"));
const html = renderAppointmentsView({
  appointments: [{
    appointment_id: "a1",
    salon_name: "<img src=x>",
    branch_name: "Centro",
    service_name: "Corte",
    professional_name: "Ana",
    starts_at: "2026-12-01T15:00:00Z",
    status: "confirmed",
    price: 80
  }]
});
assert.ok(html.includes("Confirmado"));
assert.ok(html.includes("&lt;img src=x&gt;"));
assert.ok(!html.includes("<img src=x>"));
assert.ok(html.includes("Corte"));
console.log("Testes da tela de agendamentos da cliente: OK");

const {filterAppointments,groupVisibleAppointments,appointmentDay}=await import("../utils/appointment-history.js");
const future={appointment_id:"future",org_id:"o",appointment_group_id:"g",salon_name:"Studio",service_name:"Corte QA",starts_at:"2026-12-01T01:00:00Z",ends_at:"2026-12-01T02:00:00Z",created_at:"2026-11-29T12:00:00Z",status:"confirmed",booking_source:"customer",creator_label:"Ana",timezone:"America/Campo_Grande",price:50};
const old={...future,appointment_id:"old",service_name:"Escova QA",status:"cancelled"};const now=Date.parse("2026-11-30T12:00:00Z");
assert.equal(appointmentDay(future),"2026-11-30");assert.deepEqual(filterAppointments([future,old],{tab:"upcoming",date:"2026-11-30"},now),[future]);assert.deepEqual(filterAppointments([future,old],{tab:"history"},now),[old]);assert.equal(groupVisibleAppointments([future,old]).length,1);
const grouped=renderAppointmentsView({appointments:[future,old],filters:{tab:"upcoming"},now});assert.match(grouped,/Agendamento conjunto/);assert.match(grouped,/1 de 2 serviço/);assert.match(grouped,/Agendado por/);assert.doesNotMatch(grouped,/Escova QA/);
const focused=renderAppointmentsView({appointments:[future,old],filters:{tab:"upcoming"},focusedAppointment:"old",now});assert.match(focused,/Escova QA/);assert.doesNotMatch(focused,/Corte QA/);assert.match(focused,/appointment-details" open/);

const confirmHtml=renderAppointmentsView({appointments:[future],changeOptions:[{appointment_id:"future",can_confirm:true,can_cancel:true,can_reschedule:true}],change:{appointmentId:"future",action:"confirm"},now});assert.match(confirmHtml,/Confirmar presença/);assert.match(confirmHtml,/open-confirm-appointment/);
