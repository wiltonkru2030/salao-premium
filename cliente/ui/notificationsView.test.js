/**
 * Testes da central de notificações da cliente.
 */
import assert from "node:assert/strict";
import { renderNotificationsView } from "./notificationsView.js";
assert.ok(renderNotificationsView({loading:true}).includes("Carregando notificações"));
assert.ok(renderNotificationsView({error:"Falha <script>"}).includes("Falha &lt;script&gt;"));
assert.ok(renderNotificationsView({items:[]}).includes("Nenhuma notificação"));
const html=renderNotificationsView({items:[{id:"n1",title:"Agendamento confirmado",body:"Seu horário está confirmado",created_at:"2026-11-20T10:00:00Z",read_at:null}]});
assert.ok(html.includes('data-action="mark-notification-read"'));
assert.ok(html.includes('data-action="mark-all-notifications-read"'));
console.log("Testes da tela de notificações: OK");

const {renderNotificationPreferences}=await import("./notificationsView.js");
const prefs=renderNotificationPreferences({reminders:false,appointmentChanges:true});assert.match(prefs,/data-preference="reminders" role="switch" aria-checked="false"/);assert.match(prefs,/data-preference="appointmentChanges" role="switch" aria-checked="true"/);
const {renderCustomerBell}=await import("./clientShell.js");assert.match(renderCustomerBell(127),/127 não lidas/);assert.match(renderCustomerBell(127),/99\+/);assert.match(renderCustomerBell(0),/aria-hidden="true" hidden/);

assert.match(renderNotificationsView({items:[{id:"n2",kind:"coupon_available",title:"Novo cupom disponível"}]}),/Ver cupom/);
const {renderNotifiedCouponView}=await import("./notifiedCouponView.js");
assert.match(renderNotifiedCouponView(null),/não está mais disponível/);
assert.match(renderNotifiedCouponView({code:"QA50",title:"<script>",discount_type:"fixed",discount_value:50,minimum_amount:70,ends_at:"2026-12-30T12:00:00Z",services:["Corte"]}),/QA50/);
assert.doesNotMatch(renderNotifiedCouponView({code:"QA50",title:"<script>"}),/<script>/);
