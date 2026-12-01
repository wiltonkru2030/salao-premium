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
  const result=await fetch(SUPABASE_URL+"/functions/v1/customer-pin-access",{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY},cache:"no-store",credentials:"omit",body:JSON.stringify({kind,...input})});
  if(!result.ok)throw new Error("Não foi possível acessar a conta. Confira os dados e tente novamente.");
  return result.json();
 }};
 return createCustomerPinAccess({auth,deviceVault,transport,onRecoveryCode});
}
