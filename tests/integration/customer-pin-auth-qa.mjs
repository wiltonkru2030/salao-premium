/** Teste HTTP real de identidade cliente no projeto QA. Nunca imprime PIN ou tokens. */
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
const origin="https://eaiutjqvyesboldcznyr.supabase.co";
const key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert.match(key||"",/^sb_publishable_/);
const run=String(process.env.GITHUB_RUN_ID||Date.now());
const phone="+55999"+String(Number(run.slice(-8))).padStart(8,"0");
const device=()=>randomBytes(32).toString("base64url");
const first=device(),second=device();
const fullName="QA PIN HTTP "+run;
const call=async(body,ok=true)=>{
 const res=await fetch(origin+"/functions/v1/customer-pin-access",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Origin:"http://127.0.0.1:4173"},body:JSON.stringify(body)});
 assert.equal(res.ok,ok,"HTTP inesperado para "+body.kind+": "+res.status);
 return res.json();
};
const authUser=async result=>{
 const r=await fetch(origin+"/auth/v1/user",{headers:{apikey:key,Authorization:"Bearer "+result.session.access_token}});
 assert.equal(r.status,200,"Sessão Auth inválida");
 const user=await r.json();assert.equal(user.id,result.userId);
 assert.equal(user.app_metadata.account_type,"customer");assert.equal(user.app_metadata.customer_pin_only,true);
 return user.id;
};
const pin="028493",newPin="684219";
const enrolled=await call({kind:"enroll",phone,pin,device:first,fullName,birthDate:"2000-02-29"});
const userId=await authUser(enrolled);
console.log("QA_CREATED_USER_ID="+userId);
assert.equal(enrolled.device,first);assert.match(enrolled.recoveryCode,/^[A-Za-z0-9_-]{43}$/);
const profile=await fetch(origin+"/rest/v1/customer_profiles?select=full_name,phone_e164,birth_date,phone_verified_at,email",{headers:{apikey:key,Authorization:"Bearer "+enrolled.session.access_token}});
assert.equal(profile.status,200);const rows=await profile.json();assert.equal(rows.length,1);assert.equal(rows[0].full_name,fullName);assert.equal(rows[0].phone_e164,phone);assert.equal(rows[0].birth_date,"2000-02-29");assert.equal(rows[0].phone_verified_at,null);assert.equal(rows[0].email,null);
await call({kind:"login",phone,pin:"111111",device:first},false);
assert.equal(await authUser(await call({kind:"login",phone,pin,device:first})),userId);
const recovered=await call({kind:"recover",phone,pin:newPin,device:second,proof:enrolled.recoveryCode});
assert.equal(await authUser(recovered),userId);assert.notEqual(recovered.recoveryCode,enrolled.recoveryCode);
await call({kind:"login",phone,pin,device:first},false);
console.log("Cadastro, sessão Auth, perfil, PIN inválido, recuperação e revogação HTTP QA aprovados após correção de provisionamento.");
