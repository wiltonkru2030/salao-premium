/** Liga o cliente ao serviço Supabase QA; o build live nunca habilita este módulo. */
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from "../../src/supabase/config.js";
import {nativeRuntime} from "./native-runtime.js";
import {createQaDeviceVault} from "./customer-device-vault-qa.js";
import {createCustomerPinAccess} from "./customer-pin-access.js";
export function createQaPinAccess({auth,onRecoveryCode}={}){
 const env=import.meta.env||{};
 if(env.VITE_QA_BUILD!=="true"||env.VITE_CUSTOMER_PIN_QA!=="true"||SUPABASE_URL!=="https://eaiutjqvyesboldcznyr.supabase.co")return createCustomerPinAccess();
 const deviceVault=nativeRuntime?.deviceVault||createQaDeviceVault();if(!deviceVault)return createCustomerPinAccess();
 const transport={request:async(kind,input)=>{
  let result;
  try{result=await fetch(SUPABASE_URL+"/functions/v1/customer-pin-access",{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},cache:"no-store",credentials:"omit",body:JSON.stringify({kind,...input})});}catch{throw Object.assign(new Error("Conexão indisponível"),{code:"PIN_NETWORK"});}
  if(!result.ok){
   const body=await result.json().catch(()=>null);
   const retryAfter=Number(body?.retryAfter);
   throw Object.assign(new Error("Acesso recusado"),{code:result.status===502&&kind==="otp_start"?"OTP_SEND_FAILED":result.status===503&&kind==="otp_start"?"OTP_UNAVAILABLE":result.status===429?"PIN_RATE_LIMIT":result.status===409&&kind==="enroll"?"PIN_ENROLL_CONFLICT":"",retryAfter:Number.isFinite(retryAfter)&&retryAfter>0?Math.min(3600,Math.ceil(retryAfter)):undefined});
  }
  return result.json();
 }};
 return createCustomerPinAccess({auth,deviceVault,transport,onRecoveryCode});
}
