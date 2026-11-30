import assert from "node:assert/strict";
import {listPrivacyRequests,requestPrivacy} from "./customerPrivacyService.js";
import {renderCustomerPrivacy,renderCustomerSettings} from "../ui/customerSettingsView.js";
const row={id:"qa",kind:"deletion",status:"pending",created_at:"2026-11-30T12:00:00Z"};
assert.deepEqual(await requestPrivacy({client:{rpc:async(name,args)=>{assert.equal(name,"request_customer_privacy");assert.deepEqual(args,{p_kind:"deletion"});return {data:row};}},kind:"deletion"}),row);
assert.deepEqual(await listPrivacyRequests({client:{rpc:async(name)=>{assert.equal(name,"list_my_customer_privacy_requests");return {data:[row]};}}}),[row]);
await assert.rejects(()=>requestPrivacy({client:{rpc:async()=>{}},kind:"other"}),/inválida/);
assert.match(renderCustomerPrivacy({available:true,requests:[row]}),/Protocolo: qa/);assert.doesNotMatch(renderCustomerPrivacy(),/data-action="request-customer-privacy"/);
assert.match(renderCustomerSettings({settings:{defaultCity:"<script>"},hasLocation:true}),/&lt;script&gt;/);assert.match(renderCustomerSettings(),/clear-customer-location/);
