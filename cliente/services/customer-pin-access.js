/** Contrato de acesso: só aceita sessão real emitida pelo servidor e validada pelo Auth.
 * O transporte e o cofre de dispositivo são injetados; sem ambos o fluxo falha fechado.
 * Nenhum PIN ou token é salvo pelo módulo.
 */
import {validateCustomerAccess,validateCustomerEnrollment,validateAccessPhone} from "../utils/customer-pin-fields.js";
class AccessNotice extends Error {}
const generic=()=>new Error("Não foi possível acessar a conta. Confira os dados ou recupere seu acesso.");
const unavailable=()=>new Error("O serviço de acesso está temporariamente indisponível. Tente novamente mais tarde.");
export function createCustomerPinAccess({transport,deviceVault,auth,onRecoveryCode=()=>{},legacyLogin=true,requireEnrollmentOtp=false}={}){
 let enrollmentPolicy=null;
 const configured=!!(transport?.request&&deviceVault?.read&&deviceVault?.write&&deviceVault?.remove&&auth?.setSession&&auth?.getUser&&auth?.signOut);
 async function complete(result,beforeSession){
  if(!result?.session?.access_token||!result.session.refresh_token||typeof result.userId!=="string")throw generic();
  const verified=await auth.getUser(result.session.access_token);
  if(verified.error||verified.data?.user?.id!==result.userId)throw generic();
  if(beforeSession)await beforeSession();
  const {error}=await auth.setSession({access_token:result.session.access_token,refresh_token:result.session.refresh_token});
  if(error)throw generic();
  try{
   const actual=await auth.getUser();
   if(actual.error||actual.data?.user?.id!==result.userId)throw generic();
  }catch{await auth.signOut({scope:"local"});throw generic();}
  return true;
 }
 async function request(kind,input){
  if(!configured)throw new Error("Acesso por PIN indisponível neste aparelho.");
  let result;
  try{
   const device=kind!=="login"&&deviceVault.prepare?await deviceVault.prepare(kind==="otp_recover"?"recover":kind):await deviceVault.read();
   if(kind==="login"&&!device)throw new AccessNotice("Este aparelho ainda não está autorizado. Use Esqueci meu PIN para recuperar o acesso ou entre pelo aparelho anterior.");
   result=await transport.request(kind,{...input,device});
   if(kind!=="login"){
    if(typeof result?.device!=="string"||result.device.length<43)throw generic();
    if(deviceVault.prepare&&result.device!==device)throw generic();
   }
   const accepted=await complete(result,kind!=="login"?()=>deviceVault.write(result.device):deviceVault.prepare?()=>deviceVault.write(device):null);
   if((kind!=="login"||input.showRecovery===true)&&typeof result.recoveryCode==="string"&&/^[A-Za-z0-9_-]{43}$/.test(result.recoveryCode)){
    try{onRecoveryCode(result.recoveryCode,result.userId);}catch{/* a sessão válida não é descartada por falha de apresentação */}
   }
   return accepted;
  }catch(error){
   if(!deviceVault.prepare&&kind!=="login"&&result?.device)await deviceVault.remove().catch(()=>{});
   if(error instanceof AccessNotice)throw error;
   if(error?.code==="PIN_ENROLL_CONFLICT")throw new Error("Não foi possível cadastrar. Se já possui conta, use Esqueci meu PIN.");
   if(error?.code==="PIN_RATE_LIMIT")throw new Error("Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.");
   if(error?.code==="PIN_UNAVAILABLE")throw unavailable();
   if(error?.code==="OTP_UNAVAILABLE")throw new Error("O envio pelo WhatsApp ainda não está configurado.");
   if(error?.code==="PIN_NETWORK")throw new Error("Não foi possível conectar. Confira sua internet e tente novamente.");
   throw generic();
  }
 }
 async function otpStart(phone,purpose,proof){
  if(!configured)throw new Error("Acesso indisponível.");
  const recoveryProof=purpose==="recover"&&proof?validateRecoveryProof(proof):null;
  const normalized=validateAccessPhone(phone),device=await deviceVault.prepare(purpose==="recover"?"recover":"enroll");
  try{
   const result=await transport.request("otp_start",{phone:normalized,purpose,device,...(recoveryProof?{proof:recoveryProof}:{})});
   if(typeof result?.challenge!=="string")throw generic();
   return result;
  }catch(error){
   if(error?.code==="PIN_RATE_LIMIT")throw Object.assign(new Error("Limite de solicitações atingido. Confira a contagem para reenviar."),{code:error.code,retryAfter:error.retryAfter||60});
   if(error?.code==="OTP_SEND_FAILED")throw Object.assign(new Error("Não foi possível enviar o código pelo WhatsApp. Tente novamente quando o contador liberar."),{code:error.code,retryAfter:error.retryAfter||60,invalidatesChallenge:true});
   if(error?.code==="PIN_NETWORK")throw new Error("Confira sua conexão com a internet e tente novamente.");
   if(error?.code==="PIN_UNAVAILABLE")throw unavailable();
   if(error?.code==="OTP_UNAVAILABLE")throw new Error("O envio pelo WhatsApp ainda não está configurado.");
   throw new Error("Não foi possível solicitar o código. Tente novamente.");
  }
 }
 function validateRecoveryProof(proof){if(typeof proof!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(proof))throw new Error("Confira sua chave de recuperação.");return proof;}
 function otpProof(input){if(!/^[0-9a-f-]{36}$/.test(input.challenge||"")||!/^[0-9]{6}$/.test(input.code||""))throw new Error("Solicite e informe o código de seis dígitos.");return {challenge:input.challenge,code:input.code};}
 // Falha de rede não equivale a OTP desabilitado. Nunca trocar de método silenciosamente.
 async function accessPolicy(){
  if(!configured)return {enabled:false,enrollmentOtpRequired:requireEnrollmentOtp,recoveryKeyRequiredForUnverified:false};
  let result;
  try{result=await transport.request("otp_status",{});}catch(error){if(error?.code==="PIN_UNAVAILABLE")throw unavailable();if(error?.code==="PIN_NETWORK")throw new Error("Confira sua conexão com a internet e tente novamente.");throw error;}
  if(typeof result?.enabled!=="boolean")throw new Error("Não foi possível verificar os métodos de recuperação. Tente novamente.");
  // Um servidor antigo ou uma resposta incompleta nunca libera cadastro simplificado.
  const simplified=result.enabled===true&&result.enrollmentOtpRequired===false&&result.recoveryKeyRequiredForUnverified===true&&result.unverifiedPhoneIsNonExclusive===true;
  enrollmentPolicy={enabled:result.enabled,enrollmentOtpRequired:requireEnrollmentOtp?!simplified:result.enabled&&!simplified,recoveryKeyRequiredForUnverified:simplified};
  return {...enrollmentPolicy};
 }
 async function otpStatus(){return (await accessPolicy()).enabled;}
 return {configured,legacyLogin,requireEnrollmentOtp,otpStart,otpStatus,accessPolicy,
  otpRecover:async input=>request("otp_recover",{...validateCustomerAccess(input,{newPin:true}),...otpProof(input),...(input.proof?{proof:validateRecoveryProof(input.proof)}:{})}),
  login:async input=>request("login",{...validateCustomerAccess(input,{legacy:legacyLogin}),showRecovery:input.showRecovery===true}),
  enroll:async input=>request("enroll",{...validateCustomerEnrollment(input),...(((enrollmentPolicy?.enrollmentOtpRequired??requireEnrollmentOtp)||input.challenge)?otpProof(input):{})}),
  recover:async input=>{
   const access=validateCustomerAccess(input,{newPin:true});
   if(typeof input.proof!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(input.proof))throw generic();
   return request("recover",{...access,proof:input.proof});
  }};
}
