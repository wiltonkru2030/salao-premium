/** Regressão de bloqueio, troca de conta e falha de rede, sem credenciais reais. */
import assert from "node:assert/strict";
import {lockCustomerAccess} from "./customer-access-lock.js";
let calls=[];
assert.equal(await lockCustomerAccess({signOut:async()=>calls.push("logout"),releaseHold:async()=>calls.push("release")}),true);
assert.deepEqual(calls,["release","logout"]);
calls=[];await lockCustomerAccess({signOut:async()=>calls.push("logout"),releaseHold:async()=>{throw new Error("offline");}});assert.deepEqual(calls,["logout"]);
calls=[];let current=true;assert.equal(await lockCustomerAccess({signOut:async()=>calls.push("logout"),releaseHold:async()=>{current=false;},isCurrent:()=>current}),false);assert.deepEqual(calls,[]);
await assert.rejects(()=>lockCustomerAccess({signOut:async()=>{throw new Error("offline");}}),/Não foi possível bloquear/);
console.log("Bloqueio real de sessão cliente: OK");
