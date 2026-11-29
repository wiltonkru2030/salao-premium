/** Regressão da associação pelo painel, sem rede nem código real. */
import assert from "node:assert/strict";
import {requestCustomerLinkByCode} from "./customer-link.service.js";
const orgId="550e8400-e29b-41d4-a716-446655440000",customerId="550e8400-e29b-41d4-a716-446655440001",code="550e8400-e29b-41d4-a716-446655440002";
let args;
const client={rpc:async(name,input)=>{args={name,input};return {data:code};}};
assert.equal(await requestCustomerLinkByCode({client,orgId,customerId,code}),code);
assert.deepEqual(args,{name:"request_customer_link_by_code",input:{p_org_id:orgId,p_customer_id:customerId,p_code:code}});
await assert.rejects(()=>requestCustomerLinkByCode({client,orgId,customerId,code:"123"}),/Confira/);
await assert.rejects(()=>requestCustomerLinkByCode({client:{rpc:async()=>({error:{code:"22023"}})},orgId,customerId,code}),/expirado/);
console.log("Vínculo por código: OK");
