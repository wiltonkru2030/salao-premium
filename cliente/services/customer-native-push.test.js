/** Exercita a ponte nativa com um plugin simulado; não envia FCM real. */
import assert from "node:assert/strict";
import {createNativeCustomerPush} from "./customer-native-push.js";
const id="550e8400-e29b-41d4-a716-446655440000";
const listeners=new Map(),calls=[],opened=[],received=[],stored=new Map();
let token="token-a",permission="granted",deleted=0;
const storage={getItem:async k=>stored.get(k)??null,setItem:async(k,v)=>{stored.set(k,v)},removeItem:async k=>{stored.delete(k)}};
const messaging={getToken:async()=>({token}),requestPermissions:async()=>({receive:permission}),checkPermissions:async()=>({receive:permission}),deleteToken:async()=>{deleted++},addListener:async(event,callback)=>{listeners.set(event,callback);return {remove:async()=>{if(listeners.get(event)===callback)listeners.delete(event)}}}};
const client={rpc:async(name,args)=>{assert.equal(name,"set_customer_push_device");calls.push(args);return {data:args.enabled}}};
const make=()=>createNativeCustomerPush({client,messaging,storage,configured:true,onOpen:x=>opened.push(x),onMessage:x=>received.push(x)});
let push=make();
assert.equal(await push.restore("cliente-a"),false);
assert.equal(calls.length,0);
assert.equal(await push.enable("cliente-a"),true);
assert.equal(push.enabled(),true);
listeners.get("notificationReceived")({notification:{data:{kind:"customer_update",notification_id:id}}});
listeners.get("notificationActionPerformed")({notification:{data:{kind:"customer_update",notification_id:id}}});
listeners.get("notificationActionPerformed")({notification:{data:{kind:"professional_update",notification_id:id}}});
assert.deepEqual(received,[id]);assert.deepEqual(opened,[id]);
const stale= listeners.get("notificationActionPerformed");
push.detach();stale({data:{kind:"customer_update",notification_id:id}});assert.equal(opened.length,1);
push=make();assert.equal(await push.restore("cliente-b"),false);
assert.equal(await push.restore("cliente-a"),true);
assert.equal(await push.disable(),false);assert.equal(deleted,1);assert.equal(stored.size,0);assert.equal(calls.at(-1).enabled,false);
permission="denied";await assert.rejects(()=>push.enable("cliente-b"),/Permissão/);
assert.equal(createNativeCustomerPush().configured,false);
console.log("Push nativo: consentimento, restauração, isolamento, toque e desativação aprovados em simulação.");


// Inicialização pelo toque: o plugin pode entregar o aviso antes de retornar o token.
permission="granted";
stored.clear();calls.length=0;opened.length=0;received.length=0;
const coldMessaging={...messaging,addListener:async(event,callback)=>{
 const handle=await messaging.addListener(event,callback);
 if(event==="notificationActionPerformed"){
  callback({notification:{data:{kind:"customer_update",notification_id:"invalid-id"}}});
  callback({notification:{data:{kind:"professional_update",notification_id:id}}});
  callback({notification:{data:{kind:"customer_update",notification_id:id}}});
 }
 return handle;
}};
const cold=createNativeCustomerPush({client,messaging:coldMessaging,storage,configured:true,onOpen:x=>opened.push(x),onMessage:x=>received.push(x)});
assert.equal(await cold.enable("cliente-a"),true);
assert.deepEqual(opened,[id]);assert.deepEqual(received,[]);
// O toque de uma sessão invalidada não deve produzir navegação.
const previousAction=listeners.get("notificationActionPerformed");
cold.detach();
previousAction({data:{kind:"customer_update",notification_id:id}});
assert.deepEqual(opened,[id]);
// Cancelamento de sessão enquanto a permissão está sendo consultada.
let current=true;
const interrupted=createNativeCustomerPush({client,messaging:{...messaging,requestPermissions:async()=>{current=false;return {receive:"granted"};}},storage,configured:true,onOpen:x=>opened.push(x)});
const before=calls.length;
assert.equal(await interrupted.enable("cliente-b",()=>current),false);
assert.equal(calls.length,before);assert.deepEqual(opened,[id]);
// Rotação do token durante sessão ativa registra o novo destino.
token="token-b";
push=make();assert.equal(await push.enable("cliente-a"),true);
listeners.get("tokenReceived")({token:"token-c"});
await new Promise(resolve=>setTimeout(resolve,0));
assert.deepEqual(calls.at(-1),{device_token:"token-c",enabled:true});
await push.disable();
assert.deepEqual(calls.at(-1),{device_token:"token-c",enabled:false});
console.log("Push nativo: abertura a frio, invalidação de sessão e rotação de token aprovadas em simulação.");
