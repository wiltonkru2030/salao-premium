/** Testes de centavos, paginação e falha sem totais parciais. */
import assert from "node:assert/strict";
import {readFinancePages,sumFinanceAmounts} from "./finance-pagination.js";
const data=Array.from({length:503},(_,i)=>({id:String(i),amount:0.01}));
const ranges=[];
const result=await readFinancePages(()=>({range:async(start,end)=>{ranges.push([start,end]);return {data:data.slice(start,end+1),error:null};}}),250);
assert.deepEqual(ranges,[[0,249],[250,499],[500,749]]);
assert.equal(result.length,503);
assert.equal(sumFinanceAmounts(result),5.03);
assert.equal(sumFinanceAmounts([{amount:0.1},{amount:0.2}]),0.3);
assert.equal(sumFinanceAmounts([{amount:100},{amount:-40}]),60);
assert.throws(()=>sumFinanceAmounts([{amount:0.001}]),/Valor financeiro inválido/);
assert.throws(()=>sumFinanceAmounts([{amount:null}]),/Valor financeiro inválido/);
assert.throws(()=>sumFinanceAmounts([{amount:Infinity}]),/Valor financeiro inválido/);
await assert.rejects(()=>readFinancePages(()=>({range:async()=>({data:[{id:"1"},{id:"1"}]})}),2),/mudaram durante/);
await assert.rejects(()=>readFinancePages(()=>({range:async(start)=>start===0?{data:[{id:"1"}]}:{error:new Error("segunda página")}}),1),/segunda página/);
console.log("Paginação e precisão financeiras: OK");

import {currentFinancialMonth,financialMonthBounds,centsDifference,financeCsv} from "./finance-period.js";
import {queryReports} from "../reports/reports.service.js";
import {calculateReportIndicators} from "../reports/reports.rules.js";
assert.equal(currentFinancialMonth(new Date(2026,11,2)),"2026-12");
const bounds=financialMonthBounds("2026-12");
assert.equal(bounds.start.getDate(),1);
assert.equal(bounds.end.getFullYear(),2027);
assert.equal(bounds.end.getMonth(),0);
assert.throws(()=>financialMonthBounds("2026-13"));
assert.equal(centsDifference(0.3,0.1),0.2);
assert.equal(financeCsv([["=SUM(A1)","a;b",1.25,-2]]),'\uFEFF"\'=SUM(A1)";"a;b";1,25;-2');
const calls=[];
const tables={
 service_order_payments:[{id:"p1",org_id:"o",branch_id:"a",amount:100,status:"confirmed"},{id:"p2",org_id:"o",branch_id:"b",amount:80,status:"confirmed"}],
 commissions:[{id:"c1",org_id:"o",service_order_payment_id:"p1",amount:50,status:"paid"},{id:"c2",org_id:"o",service_order_payment_id:"p2",amount:40,status:"paid"},{id:"c3",org_id:"o",service_order_payment_id:null,amount:25,status:"paid"}],
 cash_movements:[{id:"m1",org_id:"o",branch_id:"a",amount:100,movement_type:"income"},{id:"m2",org_id:"o",branch_id:"b",amount:80,movement_type:"income"}]
};
const client={from(table){
 const call={table,filters:[]};calls.push(call);
 const q={select(){return q;},eq(k,v){call.filters.push([k,v]);return q;},in(k,v){call.filters.push([k,v]);return q;},gte(){return q;},lt(){return q;},order(){return q;},async range(start,end){return {data:(tables[table]||[]).filter(row=>call.filters.every(([k,v])=>Array.isArray(v)?v.includes(row[k]):row[k]===v)).slice(start,end+1),error:null};}};
 return q;
}};
const scoped=await queryReports({supabase:client,orgId:"o",branchId:"a",startIso:bounds.startIso,endIso:bounds.endIso});
assert.equal(scoped.payments.length,1);
assert.equal(scoped.commissions.length,1);
assert.equal(scoped.paidCommissions.length,1);
assert.ok(calls.filter(c=>c.table!=="commissions").every(c=>c.filters.some(([k,v])=>k==="branch_id"&&v==="a")));
const indicators=calculateReportIndicators(scoped);
assert.equal(indicators.received,100);
assert.equal(indicators.generatedCommission,50);
assert.equal(indicators.cashIn,100);
console.log("Períodos, CSV e escopo de relatórios: OK");
