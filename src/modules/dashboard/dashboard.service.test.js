/** Testes do Dashboard com dados sintéticos; não acessam o banco. */
import assert from "node:assert/strict";
import {dashboardPeriods,netOrderReceipts,summarizeDashboardMoney,fetchDashboard,canViewDashboardFinance} from "./dashboard.service.js";
const now=new Date(2026,11,2,12);
const periods=dashboardPeriods(now);
assert.equal(periods.days.length,7);
assert.equal(periods.days[0].getMonth(),10);
assert.equal(periods.monthStart.getDate(),1);
const entry=(id,amount,category,movement_type,created_at=new Date(2026,11,2,9).toISOString())=>({id,amount,category,movement_type,created_at});
const rows=[entry("a",100,"service_order","income"),entry("b",30,"service_order_refund","expense"),entry("c",500,"supply","income"),entry("d",40,"professional_commission","expense"),entry("e",60,"service_order","income",new Date(2026,10,30,9).toISOString())];
assert.equal(netOrderReceipts(rows,periods.dayStart,periods.dayEnd),70);
const summary=summarizeDashboardMoney(rows,periods,[{amount:25,status:"pending"},{amount:-5,status:"approved"},{amount:90,status:"paid"}]);
assert.equal(summary.month,70);
assert.equal(summary.today,70);
assert.equal(summary.pending,20);
assert.equal(summary.week[4].amount,60);
assert.equal(summarizeDashboardMoney(rows,periods,null).pending,null);
assert.equal(canViewDashboardFinance("receptionist"),false);
assert.equal(canViewDashboardFinance("owner"),true);
function mock(){
 const calls=[];
 const client={from(table){
  const call={table,filters:[]};calls.push(call);
  const q={select(c,o){call.count=o?.count;return q;},eq(k,v){call.filters.push(["eq",k,v]);return q;},or(v){call.filters.push(["or",v]);return q;},gte(k,v){call.filters.push(["gte",k,v]);return q;},lt(k,v){call.filters.push(["lt",k,v]);return q;},in(k,v){call.filters.push(["in",k,v]);return q;},not(k,o,v){call.filters.push(["not",k,o,v]);return q;},order(){return q;},limit(n){call.limit=n;return q;},range(){return q;},then(resolve,reject){return Promise.resolve({error:null,count:call.count?12:null,data:table==="cash_movements"?rows:table==="commissions"?[{id:"c1",amount:25,status:"pending",service_order_payment_id:"p1"},{id:"c2",amount:10,status:"approved",service_order_payment_id:"p2"},{id:"c3",amount:5,status:"pending",service_order_payment_id:null}]:table==="service_order_payments"?[{id:"p1"}]:table==="appointments"&&!call.count?[{id:"preview"}]:[]}).then(resolve,reject);}};
  return q;
 }};
 return {client,calls};
}
const {client,calls}=mock();
const scoped=await fetchDashboard({client,orgId:"org-a",branchId:"branch-a",role:"owner",now});
assert.equal(scoped.upcoming,12);
assert.equal(scoped.appointments.length,1);
assert.equal(scoped.finance.pending,25);
assert.ok(calls.every(c=>c.filters.some(f=>f[0]==="eq"&&f[1]==="org_id"&&f[2]==="org-a")));
assert.ok(calls.filter(c=>c.table==="appointments"||c.table==="cash_movements").every(c=>c.filters.some(f=>f[0]==="eq"&&f[1]==="branch_id"&&f[2]==="branch-a")));
assert.ok(calls.filter(c=>["customers","services","professionals"].includes(c.table)).every(c=>c.filters.some(f=>f[0]==="or"&&f[1].includes("branch_id.is.null"))));
assert.ok(calls.some(c=>c.table==="commissions"));
assert.ok(calls.some(c=>c.table==="service_order_payments"&&c.filters.some(f=>f[0]==="eq"&&f[1]==="branch_id"&&f[2]==="branch-a")));
const reception=mock();
const result=await fetchDashboard({client:reception.client,orgId:"org-a",branchId:"branch-a",role:"receptionist",now});
assert.equal(result.finance,null);
assert.ok(!reception.calls.some(c=>["cash_movements","commissions"].includes(c.table)));
const global=mock();
const all=await fetchDashboard({client:global.client,orgId:"org-a",allUnits:true,role:"owner",now});
assert.equal(all.finance.pending,40);
assert.ok(global.calls.some(c=>c.table==="commissions"));
await assert.rejects(()=>fetchDashboard({client,orgId:"org-a",role:"owner",now}),/Selecione uma unidade/);
console.log("Indicadores reais do Dashboard: OK");
