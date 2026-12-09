/**
 * CANDIDATO EXCLUSIVO QA — NÃO PUBLICAR EM PRODUÇÃO.
 * Cadastro simplificado condicionado ao contrato SQL homologado, sem alterar o fluxo live.
 * Autenticação experimental de novas identidades cliente em QA.
 * PIN + credencial aleatória do aparelho, validação e limitação no servidor.
 * O Supabase Auth emite as sessões. O contato informado NÃO verifica o telefone.
 * Não faz vínculo automático com usuários Google, profissionais ou históricos existentes.
 */
import {createClient} from "npm:@supabase/supabase-js@2.119.0";
const QA="https://eaiutjqvyesboldcznyr.supabase.co";
const PRODUCTION="https://vlifbvzlyzoncefvfgol.supabase.co";
const url=Deno.env.get("SUPABASE_URL")||"";
const adminKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const publicKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
// Produção permanece fechada até configuração explícita e revisão do limite por origem.
const productionOrigins=(Deno.env.get("CUSTOMER_PIN_ALLOWED_ORIGINS")||"").split(",").map(x=>x.trim()).filter(x=>{try{const u=new URL(x);return u.protocol==="https:"&&u.origin===x;}catch{return false;}});
const productionEnabled=url===PRODUCTION&&Deno.env.get("CUSTOMER_PIN_PRODUCTION_ENABLED")==="true"&&productionOrigins.length>0;
// Não permite ativação do fluxo novo em produção neste candidato.
const provisionalRequested=url===QA&&Deno.env.get("CUSTOMER_PIN_PROVISIONAL_QA")==="true";
const encoder=new TextEncoder();
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const unhex=(value:string)=>Uint8Array.from(value.match(/../g)||[],x=>parseInt(x,16));
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const same=(a:string,b:string)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
const deviceFormat=/^[A-Za-z0-9_-]{43}$/;
const phoneFormat=/^\+55[1-9][0-9]9[0-9]{8}$/;
const pinFormat=url===PRODUCTION?/^[0-9]{6}$/:/^(?:[0-9]{4}|[0-9]{6})$/;
// PINs antigos: compatibilidade exclusiva do QA. Produção exige seis dígitos.
function strongPin(pin:string){return /^[0-9]{6}$/.test(pin)&&!/^([0-9])\1{5}$/.test(pin)&&!["123456","654321","012345","987654","111222","123123","121212","112233","010101","000123"].includes(pin);}
const aliasFormat=/^sp-[a-f0-9]{40}@customer\.invalid$/;
const denied=()=>new Error("ACCESS_DENIED");
const wa={
 enabled:Deno.env.get("CUSTOMER_WHATSAPP_OTP_ENABLED")==="true",
 token:Deno.env.get("CUSTOMER_WHATSAPP_ACCESS_TOKEN")||"",
 phoneId:Deno.env.get("CUSTOMER_WHATSAPP_PHONE_NUMBER_ID")||"",
 template:Deno.env.get("CUSTOMER_WHATSAPP_OTP_TEMPLATE")||"salao_premium_codigo",
 version:Deno.env.get("CUSTOMER_WHATSAPP_GRAPH_VERSION")||"v26.0",
 language:"pt_BR"
};
const waReady=()=>wa.enabled&&!!wa.token&&/^[0-9]{5,25}$/.test(wa.phoneId)&&/^[a-z0-9_]+$/.test(wa.template)&&/^v[0-9]+\.0$/.test(wa.version);
function randomOtp(){const n=new Uint32Array(1);do{crypto.getRandomValues(n);}while(n[0]>=4294000000);return String(n[0]%1000000).padStart(6,"0");}
async function sendOtp(phone:string,code:string){
 const res=await fetch("https://graph.facebook.com/"+wa.version+"/"+wa.phoneId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+wa.token,"Content-Type":"application/json"},signal:AbortSignal.timeout(10000),body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:phone.slice(1),type:"template",template:{name:wa.template,language:{code:wa.language},components:[{type:"body",parameters:[{type:"text",text:code}]},{type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:code}]}]}})});
 // Nunca imprimir código, número, token ou conteúdo de resposta da Meta.
 const result=await res.json().catch(()=>null);
 // Diagnóstico limitado a números de erro e estados conhecidos: não registrar corpo,
 // identificadores de destinatário, token, código OTP ou ID da mensagem.
 const safeNumber=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)?v:null;
 if(!res.ok){
  console.warn("CUSTOMER_WHATSAPP_OTP_SEND_FAILED",JSON.stringify({http:res.status,code:safeNumber(result?.error?.code),subcode:safeNumber(result?.error?.error_subcode)}));
  return false;
 }
 const message=result?.messages?.[0];
 if(typeof message?.id!=="string"||!message.id){
  console.warn("CUSTOMER_WHATSAPP_OTP_NO_MESSAGE_ID",res.status);
  return false;
 }
 const state=["accepted","held_for_quality_assessment","paused"].includes(message.message_status)?message.message_status:"unspecified";
 console.info("CUSTOMER_WHATSAPP_OTP_API_ACCEPTED",JSON.stringify({http:res.status,state}));
 return state!=="paused";
}
function acceptableOrigin(origin:string){
 if(url===PRODUCTION)return productionEnabled&&productionOrigins.includes(origin);
 if(url!==QA)return false;
 if(["http://127.0.0.1:4173","http://localhost:4173","capacitor://localhost","https://localhost"].includes(origin))return true;
 return /^https:\/\/salao-premium--professional-qa-[a-z0-9-]+\.web\.app$/.test(origin);
}
function birthValid(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"1900-01-01"||value>new Date().toISOString().slice(0,10))return false;
 const date=new Date(value+"T00:00:00.000Z");return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin")||"";
 const headers={"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin",
  "Access-Control-Allow-Origin":acceptableOrigin(origin)?origin:"null",
  "Access-Control-Allow-Headers":"content-type,apikey,authorization,x-client-info",
  "Access-Control-Allow-Methods":"POST, OPTIONS"};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if((url!==QA&&!productionEnabled)||!adminKey||!publicKey)return reply(503,{error:"Acesso indisponível."});
 if(!acceptableOrigin(origin))return reply(403,{error:"Acesso indisponível."});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{error:"Método indisponível."});
 try{
  if(Number(req.headers.get("content-length")||0)>4096)return reply(413,{error:"Solicitação inválida."});
  const raw=await req.text();if(raw.length>4096)throw denied();
  const input=JSON.parse(raw);
  const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
  const admin=createClient(url,adminKey,opts),client=createClient(url,publicKey,opts);
  async function rpc(name:string,args:Record<string,unknown>={}){
   const {data,error}=await admin.rpc(name,args);if(error)throw new Error("SERVICE_ERROR");return data;
  }
  let provisional=false;
  if(provisionalRequested){
   // Se a configuração experimental for solicitada, falhar fechado caso
   // o contrato SQL não esteja disponível. Nunca presumir que ele existe.
   if(!waReady()||await rpc("customer_pin_service_provisional_ready")!==true)
    return reply(503,{error:"Cadastro em homologação indisponível."});
   provisional=true;
  }
  if(input?.kind==="otp_status")return reply(200,{enabled:waReady(),...(provisional?{
   enrollmentOtpRequired:false,recoveryKeyRequiredForUnverified:true,unverifiedPhoneIsNonExclusive:true
  }:{})});
  if(!input||!["enroll","login","recover","otp_start","otp_recover"].includes(input.kind)||typeof input.phone!=="string"||!phoneFormat.test(input.phone)||typeof input.device!=="string"||!deviceFormat.test(input.device))throw denied();
  if(input.kind!=="otp_start"&&(typeof input.pin!=="string"||!pinFormat.test(input.pin)))throw denied();
  const {kind,phone,pin,device}=input;
  // Cadastro público nunca pode prosseguir sem confirmação do WhatsApp configurada.
  if(url===PRODUCTION&&kind==="enroll"&&!waReady())return reply(503,{error:"Confirmação WhatsApp indisponível."});
  if(kind!=="login"&&kind!=="otp_start"&&!strongPin(pin))return reply(422,{error:"Crie um PIN de seis dígitos que não seja óbvio."});
  const pepper=await rpc("customer_pin_service_secret");
  if(typeof pepper!=="string"||!/^[a-f0-9]{64}$/.test(pepper))throw denied();
  const key=await crypto.subtle.importKey("raw",unhex(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  async function digest(...values:string[]){return new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(JSON.stringify(values))));}
  async function hash(...values:string[]){return hex(await digest(...values));}
  const deviceDigest=await hash("device",device);
  const accountDigest=await hash("phone",phone);
  async function optionalProof(){
   if(input.proof===undefined||input.proof==="")return null;
   if(typeof input.proof!=="string"||!deviceFormat.test(input.proof))throw denied();
   return hash("recovery-key",input.proof);
  }
  if(kind==="otp_start"){
   if(!waReady())return reply(503,{error:"Envio WhatsApp ainda não configurado."});
   const purpose=input.purpose;
   if(!["enroll","recover"].includes(purpose))throw denied();
   const id=crypto.randomUUID(),code=randomOtp();
   if(provisional&&purpose!=="recover")throw denied();
   const codeDigest=await hash("whatsapp-otp",id,phone,purpose,deviceDigest,code);
   const reserved=provisional
    ?await rpc("customer_wa_otp_reserve_recovery_v2",{p_id:id,p_phone:phone,p_device:deviceDigest,p_code:codeDigest,p_proof_digest:await optionalProof()})
    :await rpc("customer_wa_otp_reserve",{p_id:id,p_phone:phone,p_purpose:purpose,p_device:deviceDigest,p_code:codeDigest});
   const retryAfter=Math.min(3600,Math.max(1,Number(reserved?.retryAfter)||60));
   if(!reserved?.allowed)return reply(429,{error:"Aguarde antes de solicitar outro código.",code:"OTP_RATE_LIMIT",retryAfter});
   if(reserved.send){
    let accepted=false;
    try{accepted=await sendOtp(phone,code);}catch{console.warn("CUSTOMER_WHATSAPP_OTP_TRANSPORT_FAILED");}
    // Cadastro pode informar falha de transporte. Recuperação mantém resposta neutra
    // para não expor a existência de conta pelo número consultado.
    if(!accepted&&purpose==="enroll")return reply(502,{error:"Não foi possível enviar o código pelo WhatsApp.",code:"OTP_SEND_FAILED",retryAfter});
   }
   return reply(200,{challenge:id,expiresIn:600,retryAfter});
  }
  async function verifyOtp(purpose:string){
   if(!waReady()||typeof input.challenge!=="string"||!/^[0-9a-f-]{36}$/.test(input.challenge)||typeof input.code!=="string"||!/^[0-9]{6}$/.test(input.code))throw denied();
   if(await rpc("customer_wa_otp_verify",{p_id:input.challenge,p_phone:phone,p_purpose:purpose,p_device:deviceDigest,p_code:await hash("whatsapp-otp",input.challenge,phone,purpose,deviceDigest,input.code)})!==true)throw denied();
  }
  // Limite global conservador também em produção; não confiar em cabeçalhos de IP enviados pelo cliente.
 // Revisar capacidade e mitigação de indisponibilidade antes de habilitar produção.
  if(await rpc("customer_pin_service_attempt",{p_account:accountDigest,p_device:deviceDigest,p_origin:await hash(url===QA?"qa-global":"production-global")})!==true)return reply(429,{error:"Não foi possível acessar. Tente novamente mais tarde."});
  async function pinVerifier(salt:string){
   const material=await crypto.subtle.importKey("raw",await digest("pin",device,phone,pin),"PBKDF2",false,["deriveBits"]);
   return hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unhex(salt),iterations:100000},material,256)));
  }
  async function getDevice(){return await rpc("customer_pin_service_device",{p_device:deviceDigest});}
  async function verifiedDevice(){
   const row=await getDevice();
   if(!row||row.revoked||typeof row.salt!=="string"||!same(await pinVerifier(row.salt),row.verifier))throw denied();
   return row;
  }
  async function customer(userId:string){
   const {data,error}=await admin.auth.admin.getUserById(userId);
   const user=data?.user;
   if(error||!user||user.app_metadata?.account_type!=="customer"||user.app_metadata?.customer_pin_only!==true||!aliasFormat.test(user.email||""))throw denied();
   const checks=await Promise.all([
    admin.from("org_memberships").select("user_id").eq("user_id",userId).limit(1),
    admin.from("branch_memberships").select("user_id").eq("user_id",userId).limit(1),
    admin.from("professionals").select("id").eq("profile_id",userId).limit(1)
   ]);
   if(checks.some(x=>x.error||x.data?.length))throw denied();
   return user;
  }
  async function issue(userId:string,revokeOld=false){
   const user=await customer(userId);
   const email=user.email!;
   const password=await hash("auth-password",email);
   let auth=await client.auth.signInWithPassword({email,password});
   if(auth.error||!auth.data.session||auth.data.user?.id!==userId)throw denied();
   if(revokeOld){
    const out=await client.auth.signOut({scope:"global"});if(out.error)throw denied();
    auth=await client.auth.signInWithPassword({email,password});
   }
   if(auth.error||!auth.data.session||auth.data.user?.id!==userId)throw denied();
   const active=await getDevice();
   if(!active||active.revoked||active.userId!==userId){await client.auth.signOut({scope:"local"});throw denied();}
   return {userId,session:{access_token:auth.data.session.access_token,refresh_token:auth.data.session.refresh_token}};
  }
  if(kind==="login"){
   const row=await verifiedDevice();
   const result=await issue(row.userId);
   // Exportação só depois da prova do PIN e da credencial do aparelho ativo.
   return reply(200,input.showRecovery===true?{...result,recoveryCode:b64(await digest("recovery-code",device))}:result);
  }
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  const verifier=await pinVerifier(salt);
  const recoveryCode=b64(await digest("recovery-code",device));
  const recoveryDigest=await hash("recovery-key",recoveryCode);
  if(kind==="otp_recover"){
   let userId;
   if(provisional){
    if(!waReady()||typeof input.challenge!=="string"||!/^[0-9a-f-]{36}$/.test(input.challenge)||typeof input.code!=="string"||!/^[0-9]{6}$/.test(input.code))throw denied();
    userId=await rpc("customer_wa_otp_complete_recovery_v2",{p_id:input.challenge,p_phone:phone,p_device:deviceDigest,
     p_code:await hash("whatsapp-otp",input.challenge,phone,"recover",deviceDigest,input.code),
     p_proof_digest:await optionalProof(),p_verifier:verifier,p_salt:salt,p_new:recoveryDigest});
   }else{
    await verifyOtp("recover");
    userId=await rpc("customer_wa_otp_apply_recovery",{p_id:input.challenge,p_phone:phone,p_device:deviceDigest,p_verifier:verifier,p_salt:salt,p_new:recoveryDigest});
   }
   if(typeof userId!=="string")throw denied();
   return reply(200,{...await issue(userId,true),device,...(provisional?{recoveryCode}:{})});
  }
  if(kind==="recover"){
   if(typeof input.proof!=="string"||!deviceFormat.test(input.proof))throw denied();
   const old=await hash("recovery-key",input.proof);
   const userId=await rpc("customer_pin_service_recovery_owner",{p_recovery:old});
   if(typeof userId!=="string")throw denied();
   const owner=await customer(userId);
   // Novas contas provisórias devem confirmar posse pelo WhatsApp na redefinição.
   if(owner.app_metadata?.customer_pin_provisional===true)throw denied();
   const profile=await admin.from("customer_profiles").select("phone_e164").eq("auth_user_id",userId).maybeSingle();
   if(profile.error||profile.data?.phone_e164!==phone)throw denied();
   if(await rpc("customer_pin_service_recover",{p_user:userId,p_old:old,p_device:deviceDigest,p_verifier:verifier,p_salt:salt,p_new:recoveryDigest})!==true)throw denied();
   return reply(200,{...await issue(userId,true),device,recoveryCode});
  }
  const fullName=typeof input.fullName==="string"?input.fullName.trim().replace(/\s+/g," "):"";
  if(fullName.length<2||fullName.length>120||fullName.toLowerCase()==="cliente"||typeof input.birthDate!=="string"||!birthValid(input.birthDate))throw denied();
  const existing=await getDevice();
  if(existing){
   const row=await verifiedDevice();return reply(200,{...await issue(row.userId),device,recoveryCode});
  }
  // Cadastro anterior continua intacto. Só QA autorizado pode criar nova
  // identidade provisória, nunca vincular uma conta já existente pelo telefone.
  if(!provisional){
   const duplicate=await admin.from("customer_profiles").select("auth_user_id").eq("phone_e164",phone).limit(1);
   if(duplicate.error)throw denied();
   if(duplicate.data?.length)return reply(409,{error:"Não foi possível cadastrar. Se já possui conta, utilize a recuperação de acesso."});
  }
  const enrollmentRequiresOtp=!provisional&&(url===PRODUCTION||wa.enabled);
  if(enrollmentRequiresOtp)await verifyOtp("enroll");
  // Identidade técnica nova por inscrição: não reutiliza alias consumido de conta excluída.
  // Login continua pelo dispositivo existente; o alias não depende mais do dispositivo.
  const email="sp-"+hex(crypto.getRandomValues(new Uint8Array(20)))+"@customer.invalid";
  const password=await hash("auth-password",email);
  if(await rpc("customer_pin_service_reserve_provisioning",{p_email:email})!==true){console.warn("CUSTOMER_ENROLL_FAILED","provisioning_reservation");throw denied();}
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true,
   app_metadata:{account_type:"customer",customer_pin_only:true,...(provisional?{customer_pin_provisional:true}:{})},user_metadata:{full_name:fullName}});
  if(created.error||!created.data.user?.id){console.warn("CUSTOMER_ENROLL_FAILED","auth_create");throw denied();}
  const userId=created.data.user.id;
  await customer(userId);
  const profile=await admin.from("customer_profiles").insert({auth_user_id:userId,full_name:fullName,phone_e164:phone,birth_date:input.birthDate,email:null});
  if(profile.error){
   console.warn("CUSTOMER_ENROLL_FAILED","profile_insert");
   // Exclusivamente a identidade recém-criada nesta requisição, nunca contas existentes.
   await admin.auth.admin.deleteUser(userId);
   if(profile.error.code==="23505")return reply(409,{error:"Não foi possível cadastrar. Se já possui conta, utilize a recuperação de acesso."});
   throw denied();
  }
  // Se a inscrição falhar antes do vínculo completo, remover só a identidade
  // criada nesta requisição. Não deixar perfil incompleto bloquear nova tentativa.
  try{
   if(await rpc("customer_pin_service_enroll",{p_user:userId,p_device:deviceDigest,p_verifier:verifier,p_salt:salt,p_recovery:recoveryDigest})!==true){console.warn("CUSTOMER_ENROLL_FAILED","device_enroll");throw denied();}
   if(enrollmentRequiresOtp&&await rpc("customer_wa_otp_bind",{p_id:input.challenge,p_user:userId,p_device:deviceDigest})!==true){console.warn("CUSTOMER_ENROLL_FAILED","otp_bind");throw denied();}
  }catch(error){
   const cleanup=await admin.auth.admin.deleteUser(userId);
   if(cleanup.error)console.warn("CUSTOMER_ENROLL_FAILED","cleanup");
   throw error;
  }
  const session=await issue(userId);
  console.info("CUSTOMER_ENROLL_COMPLETE");
  return reply(200,{...session,device,...(enrollmentRequiresOtp?{}:{recoveryCode})});
 }catch{
  // Não retornar erros internos, códigos, credenciais ou existência de conta.
  return reply(400,{error:"Não foi possível concluir o acesso. Confira seus dados."});
 }
});
