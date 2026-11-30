/** Teste de seleção, conflito, preço e contrato de confirmação conjunta. */
import assert from "node:assert/strict";
import {addGroupSelection,summarizeGroup,groupBookingPayload} from "./group-booking.js";
import {bookCustomerServiceGroup} from "../services/groupBookingService.js";
const start=Date.now()+86400000,slot={starts_at:new Date(start).toISOString(),professional_id:"p",professional_name:"Ana"},service={service_id:"s1",service_name:"Corte",price:50,duration_minutes:30};
const first=addGroupSelection([],{service,slot,date:"2026-12-01"});
assert.throws(()=>addGroupSelection(first,{service:{...service,service_id:"s2"},slot,date:"2026-12-01"}),/mesmo horário/);
const second=addGroupSelection(first,{service:{...service,service_id:"s2",price:70},slot:{...slot,starts_at:new Date(start+1800000).toISOString()},date:"2026-12-01"});
assert.deepEqual(summarizeGroup(second),{count:2,minutes:60,total:120});assert.equal(groupBookingPayload(second).length,2);
const id="550e8400-e29b-41d4-a716-446655440000";
const input={orgId:id,branchId:id,requestId:id,items:second};
const result={group_id:id,appointment_ids:[id,id],total:120};
assert.deepEqual(await bookCustomerServiceGroup({...input,client:{rpc:async(name,args)=>{assert.equal(name,"book_customer_service_group");assert.equal(args.p_request_id,id);assert.equal(args.p_items.length,2);return {data:result};}}}),result);
await assert.rejects(()=>bookCustomerServiceGroup({...input,client:{rpc:async()=>{throw Error("offline");}}}),e=>e.uncertain===true);
console.log("Agendamento conjunto: seleção e contrato OK");

const {readGroupRequest,rememberGroupRequest,forgetGroupRequest}=await import("../services/groupBookingRecovery.js");
const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
const other="550e8400-e29b-41d4-a716-446655440001";rememberGroupRequest(id,other,storage);assert.equal(readGroupRequest(id,storage),other);assert.equal(readGroupRequest(other,storage),null);assert.throws(()=>rememberGroupRequest(id,id,storage),/proteger/);forgetGroupRequest(id,id,storage);assert.equal(readGroupRequest(id,storage),other);forgetGroupRequest(id,other,storage);assert.equal(readGroupRequest(id,storage),null);assert.throws(()=>rememberGroupRequest(id,other,{getItem:()=>null,setItem:()=>{throw Error("blocked");}}),/proteger/);
const {resolveCustomerGroupBooking}=await import("../services/groupBookingService.js");assert.deepEqual(await resolveCustomerGroupBooking({client:{rpc:async(name,args)=>{assert.equal(name,"resolve_customer_group_booking");assert.deepEqual(args,{p_request_id:id,p_abandon:true});return {data:{status:"abandoned"}};}},requestId:id,abandon:true}),{status:"abandoned"});
