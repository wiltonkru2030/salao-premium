/** Transporte simulado: nenhum envio externo, nenhum token real. */
import assert from "node:assert/strict";
import {dispatchCustomerPush} from "../../supabase/functions/dispatch-professional-push/customer-dispatch.js";
const job={notification_id:"notice",device_id:"device",lease_id:"lease",token:"fake",title:"não confiar"};
let requests=[],finishes=[],allowed=true,status=200;
const admin={rpc:async(name,args)=>name==="claim_customer_push_deliveries"?{data:[job]}:name==="get_customer_push_title"?{data:allowed?"Seu agendamento foi cancelado":null}:(finishes.push(args),{data:true})};
const fetchImpl=async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:status===200,json:async()=>({error:{details:[{errorCode:"UNREGISTERED"}]}})};};
const run=()=>dispatchCustomerPush({admin,projectId:"example",bearer:"fake",fetchImpl});
assert.equal((await run()).sent,1);assert.deepEqual(requests[0].message.data,{kind:"customer_update",notification_id:"notice",title:"Seu agendamento foi cancelado"});
assert.equal(requests[0].message.android.notification.title,"SALÃO PREMIUM");assert.equal(requests[0].message.android.notification.visibility,"PRIVATE");assert.equal(requests[0].message.apns.payload.aps.alert.title,"SALÃO PREMIUM");assert.doesNotMatch(requests[0].message.android.notification.body,/cancelado|nome|horário/i);
assert.equal(requests[0].message.webpush.headers.TTL,"300");
allowed=false;assert.equal((await run()).retry,1);assert.equal(requests.length,1);
allowed=true;status=404;assert.equal((await run()).invalid,1);assert.equal(finishes.at(-1).outcome,"invalid");
console.log("Transporte cliente: payload, revogação e token inválido OK");
