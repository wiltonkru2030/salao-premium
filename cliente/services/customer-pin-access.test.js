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
assert.equal(await access.recover({...input,proof:"p".repeat(43)}),true);
assert.equal(calls,3);
await assert.rejects(()=>access.login({...input,pin:"123"}));assert.equal(calls,3);
stored=null;await assert.rejects(()=>access.login(input),/aparelho ainda não está autorizado/);assert.equal(calls,3);
const wrong=createCustomerPinAccess({auth:{...auth,getUser:async()=>({data:{user:{id:"other"}}})},deviceVault,transport});
await assert.rejects(()=>wrong.enroll({...input,fullName:"Pessoa QA",birthDate:"2000-02-29",confirmation:"028493"}));assert.equal(signedOut,0);assert.equal(stored,null);
assert.equal(createCustomerPinAccess().configured,false);
console.log("Contrato do acesso cliente aprovado.");

let displayed=0;stored="test-device";const exportAccess=createCustomerPinAccess({auth,deviceVault,onRecoveryCode:(code,userId)=>{assert.equal(code,"r".repeat(43));assert.equal(userId,"test-user");displayed++},transport:{request:async(kind,input)=>({userId:"test-user",session:{access_token:"fixture",refresh_token:"fixture"},recoveryCode:"r".repeat(43)})}});
await exportAccess.login(input);assert.equal(displayed,0);await exportAccess.login({...input,showRecovery:true});assert.equal(displayed,1);


// Regressões: erros OTP preservam o prazo do servidor e não criam sessão.
let otpCalls=0;
const otpVault={...deviceVault,prepare:async()=>"d".repeat(43)};
const otpAccess=(failure)=>createCustomerPinAccess({auth,deviceVault:otpVault,transport:{
 request:async(kind,body)=>{otpCalls++;assert.equal(kind,"otp_start");assert.equal(body.phone,"+5567999991234");assert.equal(body.purpose,"enroll");throw failure;}
}});
await assert.rejects(()=>otpAccess(Object.assign(new Error("limite"),{code:"PIN_RATE_LIMIT",retryAfter:317})).otpStart(input.phone,"enroll"),error=>error.code==="PIN_RATE_LIMIT"&&error.retryAfter===317);
await assert.rejects(()=>otpAccess(Object.assign(new Error("transporte"),{code:"OTP_SEND_FAILED",retryAfter:182})).otpStart(input.phone,"enroll"),error=>error.code==="OTP_SEND_FAILED"&&error.retryAfter===182&&error.invalidatesChallenge===true);
await assert.rejects(()=>otpAccess(Object.assign(new Error("offline"),{code:"PIN_NETWORK"})).otpStart(input.phone,"enroll"),/internet/);
await assert.rejects(()=>otpAccess(Object.assign(new Error("indisponível"),{code:"OTP_UNAVAILABLE"})).otpStart(input.phone,"enroll"),/não está configurado/);
assert.equal(otpCalls,4);

// PIN antigo permanece aceito no login; nunca é aceito para criar ou redefinir PIN.
stored="test-device";
let legacyCalls=0;
const legacyAccess=createCustomerPinAccess({auth,deviceVault,transport:{request:async(kind,body)=>{
 legacyCalls++;assert.equal(kind,"login");assert.equal(body.pin,"0284");return {userId:"test-user",session:{access_token:"fixture",refresh_token:"fixture"}};
}}});
assert.equal(await legacyAccess.login({...input,pin:"0284"}),true);
await assert.rejects(()=>legacyAccess.enroll({...input,pin:"0284",confirmation:"0284",fullName:"Pessoa QA",birthDate:"2000-02-29"}),/seis dígitos/);
await assert.rejects(()=>legacyAccess.recover({...input,pin:"0284",proof:"p".repeat(43)}),/seis dígitos/);
await assert.rejects(()=>legacyAccess.otpRecover({...input,challenge:"invalid",code:"123456"}),/Solicite e informe/);
assert.equal(legacyCalls,1);
console.log("Regressões OTP, PIN legado e recuperação aprovadas.");


// Feedback de autenticação: erros técnicos do OAuth não são exibidos ao cliente.
const {customerMessage}=await import("../ui/customerFeedback.js");
assert.match(customerMessage(new Error("Unsupported provider: missing OAuth secret")),/Google ainda não está disponível/);
assert.match(customerMessage("redirect_uri_mismatch"),/inicie novamente/);
assert.match(customerMessage("access_denied"),/cancelada/);
assert.match(customerMessage("Failed to fetch"),/internet/);
assert.doesNotMatch(customerMessage("SQLSTATE permission denied"),/SQLSTATE|permission denied/);
console.log("Feedback de autenticação em português: OK");

// Não confundir indisponibilidade do gateway com ausência de OTP.
assert.equal(await createCustomerPinAccess().otpStatus(),false);
const statusAccess=request=>createCustomerPinAccess({auth,deviceVault,transport:{request}});
assert.equal(await statusAccess(async()=>({enabled:false})).otpStatus(),false);
assert.equal(await statusAccess(async()=>({enabled:true})).otpStatus(),true);
await assert.rejects(()=>statusAccess(async()=>({})).otpStatus(),/métodos de recuperação/);
await assert.rejects(()=>statusAccess(async()=>{throw new Error("offline")}).otpStatus(),/offline/);
await assert.rejects(()=>access.recover({...input,proof:"p".repeat(32)}));

// Produção: não aceitar PIN legado nem cadastrar sem prova OTP.
let liveCalls=0;
const liveAccess=createCustomerPinAccess({auth,deviceVault,legacyLogin:false,requireEnrollmentOtp:true,transport:{request:async()=>{liveCalls++;throw new Error("unexpected transport");}}});
await assert.rejects(()=>liveAccess.login({...input,pin:"0284"}),/seis dígitos/);
await assert.rejects(()=>liveAccess.enroll({...input,fullName:"Pessoa QA",birthDate:"2000-02-29",confirmation:"028493"}),/Solicite e informe/);
assert.equal(liveCalls,0);
console.log("Produção: PIN de seis dígitos e prova OTP obrigatória no cadastro.");

// Ausência do serviço não deve ser apresentada como erro de PIN ou confirmação desabilitada.
const offlineGateway=Object.assign(new Error("backend"),{code:"PIN_UNAVAILABLE"});
const outage=createCustomerPinAccess({auth,deviceVault:otpVault,transport:{request:async()=>{throw offlineGateway;}}});
await assert.rejects(()=>outage.otpStatus(),/temporariamente indisponível/);
await assert.rejects(()=>outage.otpStart(input.phone,"enroll"),/temporariamente indisponível/);
stored="test-device";
await assert.rejects(()=>outage.login(input),/temporariamente indisponível/);


// Cadastro simplificado só é oferecido após negociação explícita de todos os contratos.
const fixtureEnrollment={...input,fullName:"Pessoa QA",birthDate:"2000-02-29",confirmation:"028493"};
for(const status of [{enabled:true},{enabled:true,enrollmentOtpRequired:false},{enabled:true,enrollmentOtpRequired:false,recoveryKeyRequiredForUnverified:true}]){
 const old=createCustomerPinAccess({auth,deviceVault:otpVault,requireEnrollmentOtp:true,legacyLogin:false,transport:{request:async kind=>{assert.equal(kind,"otp_status");return status;}}});
 assert.equal((await old.accessPolicy()).enrollmentOtpRequired,true);
 await assert.rejects(()=>old.enroll(fixtureEnrollment),/Solicite e informe/);
}
let enrollmentBody,recoveryBody;
const draft=createCustomerPinAccess({auth,deviceVault:otpVault,requireEnrollmentOtp:true,legacyLogin:false,transport:{request:async(kind,body)=>{
 if(kind==="otp_status")return {enabled:true,enrollmentOtpRequired:false,recoveryKeyRequiredForUnverified:true,unverifiedPhoneIsNonExclusive:true};
 if(kind==="enroll")enrollmentBody=body;
 if(kind==="otp_recover")recoveryBody=body;
 return {userId:"test-user",session:{access_token:"fixture",refresh_token:"fixture"},device:"d".repeat(43)};
}}});
await assert.rejects(()=>draft.enroll(fixtureEnrollment),/Solicite e informe/);
assert.deepEqual(await draft.accessPolicy(),{enabled:true,enrollmentOtpRequired:false,recoveryKeyRequiredForUnverified:true});
assert.equal(await draft.enroll(fixtureEnrollment),true);
assert.equal(Object.hasOwn(enrollmentBody,"code"),false);
assert.equal(Object.hasOwn(enrollmentBody,"challenge"),false);
await draft.otpRecover({...input,challenge:"550e8400-e29b-41d4-a716-446655440000",code:"123456",proof:"r".repeat(43)});
assert.equal(recoveryBody.proof,"r".repeat(43));
await assert.rejects(()=>draft.otpRecover({...input,challenge:"550e8400-e29b-41d4-a716-446655440000",code:"123456",proof:"short"}),/chave de recuperação/);
const {renderCustomerEnrollmentView}=await import("../ui/customerEnrollmentView.js");
const {renderCustomerPinRecoveryView}=await import("../ui/customerPinRecoveryView.js");
const simplifiedForm=renderCustomerEnrollmentView({available:true,otp:false,saveRecoveryKey:true});
assert.doesNotMatch(simplifiedForm,/data-otp-panel|customer-wa-send-enroll/);
assert.match(simplifiedForm,/guarde sua chave de recuperação/);
assert.match(renderCustomerPinRecoveryView({available:true,otp:true,recoveryKeyRequiredForUnverified:true}),/name="proof"/);
assert.doesNotMatch(renderCustomerPinRecoveryView({available:true,otp:true}),/name="proof"/);
console.log("Política negociada de cadastro simplificado: regressões e compatibilidade.");


// O primeiro OTP de recuperação pode precisar da chave já na reserva.
let startBody;
const recoveryStart=createCustomerPinAccess({auth,deviceVault:otpVault,transport:{request:async(kind,body)=>{
 assert.equal(kind,"otp_start");startBody=body;return {challenge:"fixture"};
}}});
await recoveryStart.otpStart(input.phone,"recover","r".repeat(43));
assert.equal(startBody.proof,"r".repeat(43));
await assert.rejects(()=>recoveryStart.otpStart(input.phone,"recover","short"),/chave de recuperação/);
await recoveryStart.otpStart(input.phone,"recover");
assert.equal(Object.hasOwn(startBody,"proof"),false);
await recoveryStart.otpStart(input.phone,"enroll","r".repeat(43));
assert.equal(Object.hasOwn(startBody,"proof"),false);
const firstRecovery=renderCustomerPinRecoveryView({available:true,otp:true,recoveryKeyRequiredForUnverified:true});
assert.ok(firstRecovery.indexOf('name="proof"')<firstRecovery.indexOf('data-otp-send'));


// A troca de chave invalida o desafio e preserva o cooldown do telefone.
const {createOtpController}=await import("../ui/customerOtpController.js");
const originalObserver=globalThis.MutationObserver;
globalThis.MutationObserver=class{observe(){} disconnect(){}};
const fields={phone:{value:"67999991234"},proof:{value:"a".repeat(43)},challenge:{value:""},code:{value:""}};
const nodes=new Map();
const fixtureForm={elements:fields,isConnected:true,querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{dataset:{}});return nodes.get(selector);}};
const fixtureRoot={querySelectorAll:()=>[fixtureForm],addEventListener(){},removeEventListener(){}};
let time=1000;
const controller=createOtpController(fixtureRoot,{now:()=>time});
try{
 await controller.send(fixtureForm,"recover",async(phone,proof)=>{
  assert.equal(phone,"+5567999991234");assert.equal(proof,"a".repeat(43));
  assert.equal(fields.proof.readOnly,true);assert.equal(fields.phone.readOnly,true);
  return {challenge:"fixture-one",retryAfter:60,expiresIn:600};
 });
 assert.equal(fields.challenge.value,"fixture-one");
 assert.equal(fixtureForm.querySelector("[data-otp-protected]").hidden,false);
 assert.equal(fields.proof.readOnly,false);
 fields.code.value="123456";fields.proof.value="b".repeat(43);controller.refresh();
 assert.equal(fields.challenge.value,"");assert.equal(fields.code.value,"");
 assert.equal(fixtureForm.querySelector("[data-otp-protected]").hidden,true);
 assert.equal(fixtureForm.querySelector("[data-otp-send]").disabled,true);
 fields.proof.value="a".repeat(43);controller.refresh();
 assert.equal(fields.challenge.value,"");
 time+=61000;
 await controller.send(fixtureForm,"recover",async()=>{fields.proof.value="b".repeat(43);return {challenge:"stale-response"};});
 assert.equal(fields.challenge.value,"");
 assert.equal(fixtureForm.querySelector("[data-otp-protected]").hidden,true);
}finally{controller.destroy();if(originalObserver===undefined)delete globalThis.MutationObserver;else globalThis.MutationObserver=originalObserver;}
