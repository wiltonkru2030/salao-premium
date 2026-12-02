/** Consulta apenas o endpoint público de configuração; não inicia OAuth nem envia dados. */
const base=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if(base!=="https://eaiutjqvyesboldcznyr.supabase.co"||!key)throw Error("Somente QA");
try{
 const response=await fetch(base+"/auth/v1/settings",{headers:{apikey:key},signal:AbortSignal.timeout(8000)});
 if(!response.ok)console.log("GOOGLE_QA_SETTINGS_HTTP="+response.status);
 else{const data=await response.json();console.log("GOOGLE_QA_PROVIDER_ENABLED="+String(data.external?.google===true));console.log("GOOGLE_QA_MANUAL_LINKING="+String(data.security_manual_linking_enabled===true));}
}catch{console.log("GOOGLE_QA_SETTINGS_UNAVAILABLE=true");}
