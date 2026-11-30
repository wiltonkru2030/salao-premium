import assert from "node:assert/strict";import {fetchCouponWallet} from "./couponWalletService.js";import {renderCouponWallet} from "../ui/couponWalletView.js";
const data={offers:[{notification_id:"n",coupon:{title:"QA <script>",discount_type:"fixed",discount_value:20,ends_at:"2026-12-01T12:00:00Z"}},{notification_id:"old",coupon:null}],history:[{salon_name:"QA",discount_amount:20,original_amount:100,final_amount:80,appointment_id:"a"}]};
assert.deepEqual(await fetchCouponWallet({client:{rpc:async name=>{assert.equal(name,"get_my_customer_coupon_wallet");return {data};}}}),data);
await assert.rejects(()=>fetchCouponWallet({client:{rpc:async()=>({error:{code:"PGRST202"}})}}),/ativada/);
const offers=renderCouponWallet(data);assert.match(offers,/Ver condições/);assert.match(offers,/não estão mais disponíveis/);assert.doesNotMatch(offers,/<script>/);
const history=renderCouponWallet({...data,tab:"history"});assert.match(history,/Desconto registrado/);assert.match(history,/wallet-appointment/);assert.match(history,/não comprovantes de pagamento/);
