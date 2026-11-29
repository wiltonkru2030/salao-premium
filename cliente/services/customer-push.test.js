/** Testes de isolamento de configuração e conteúdo público do push. */
import assert from "node:assert/strict";
import {readCustomerPushConfig,customerPushNotice} from "./customer-push.js";
import {professionalFirebaseConfig} from "../../professional/firebase-public.config.js";
const config={...professionalFirebaseConfig,appId:"1:357526985236:web:qa-customer"};
const env={VITE_CUSTOMER_PUSH:"true",VITE_CUSTOMER_FIREBASE_CONFIG:JSON.stringify(config),VITE_CUSTOMER_FIREBASE_VAPID_KEY:"test"};
assert.ok(readCustomerPushConfig(env));assert.equal(readCustomerPushConfig({...env,VITE_CUSTOMER_FIREBASE_CONFIG:JSON.stringify(professionalFirebaseConfig)}),null);
assert.equal(readCustomerPushConfig({}),null);
const id="550e8400-e29b-41d4-a716-446655440000";
assert.equal(customerPushNotice({data:{kind:"professional_update",notification_id:id}}),null);
const notice=customerPushNotice({data:{kind:"customer_update",notification_id:id,title:"Seu agendamento foi cancelado",body:"privado"}});
assert.equal(notice.title,"Seu agendamento foi cancelado");assert.doesNotMatch(notice.options.body,/privado/);assert.match(notice.options.tag,/sp-customer-alert/);
assert.equal(customerPushNotice({data:{kind:"customer_update",notification_id:id,title:"nome privado"}}).title,"SALÃO PREMIUM");
console.log("Push cliente: configuração e payload isolados");
