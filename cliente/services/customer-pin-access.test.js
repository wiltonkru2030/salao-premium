/** Testes do contrato de sessão, usando somente dependências simuladas. */
import assert from "node:assert/strict";
import {createCustomerPinAccess} from "./customer-pin-access.js";
let calls=0,stored="test-device",signedOut=0;
const auth={setSession:async()=>({error:null}),getUser:async()=>({data:{user:{id:"test-user"}}}),signOut:async()=>{signedOut++}};
const deviceVault={read:async()=>stored,write:async v=>{stored=v},remove:async()=>{stored=null}};
const transport={request:async(kind,input)=>{calls++;assert.equal(input.pin,"028493");assert.equal(input.phone,"+5567999991234");return {userId:"test-user",session:{access_token:"fixture",refresh_token:"fixture"},device:"x".repeat(43)}}};
const access=createCustomerPinAccess({auth,deviceVault,transport});
const input={phone:"67999991234",pin:"028493"};
assert.equal(await access.login(input),true);
assert.equal(await access.enroll({...input,fullName:"Pessoa QA",birthDate:"2000-02-29",confirmation:"028493"}),true);
assert.equal(stored,"x".repeat(43));
assert.equal(await access.recover({...input,proof:"p".repeat(32)}),true);
assert.equal(calls,3);
await assert.rejects(()=>access.login({...input,pin:"123"}));assert.equal(calls,3);
stored=null;await assert.rejects(()=>access.login(input),/aparelho ainda não está autorizado/);assert.equal(calls,3);
const wrong=createCustomerPinAccess({auth:{...auth,getUser:async()=>({data:{user:{id:"other"}}})},deviceVault,transport});
await assert.rejects(()=>wrong.enroll({...input,fullName:"Pessoa QA",birthDate:"2000-02-29",confirmation:"028493"}));assert.equal(signedOut,0);assert.equal(stored,null);
assert.equal(createCustomerPinAccess().configured,false);
console.log("Contrato do acesso cliente aprovado.");

let displayed=0;stored="test-device";const exportAccess=createCustomerPinAccess({auth,deviceVault,onRecoveryCode:(code,userId)=>{assert.equal(code,"r".repeat(43));assert.equal(userId,"test-user");displayed++},transport:{request:async(kind,input)=>({userId:"test-user",session:{access_token:"fixture",refresh_token:"fixture"},recoveryCode:"r".repeat(43)})}});
await exportAccess.login(input);assert.equal(displayed,0);await exportAccess.login({...input,showRecovery:true});assert.equal(displayed,1);
