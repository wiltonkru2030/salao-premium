import assert from "node:assert/strict";
import { customerAuthError, safeClientRedirect, isInvalidCustomerSession,customerOAuthFailure } from "./auth-utils.js";

assert.match(customerAuthError({ code: "passkey_disabled" }), /ainda não foi habilitada/i);
assert.match(customerAuthError({ code: "webauthn_challenge_expired" }), /demorou muito/i);
assert.match(customerAuthError({ message: "Failed to fetch" }), /internet/i);
assert.equal(safeClientRedirect("https://exemplo.com"), "https://exemplo.com/cliente/");
assert.throws(() => safeClientRedirect("https://exemplo.com", "https://malicioso.com"));
console.log("Testes da autenticação do cliente concluídos.");
assert.equal(isInvalidCustomerSession({status:503}),false);assert.equal(isInvalidCustomerSession({status:401}),true);assert.equal(isInvalidCustomerSession({code:"session_not_found"}),true);assert.equal(isInvalidCustomerSession(new TypeError("offline")),false);
assert.match(customerOAuthFailure("https://example.test/cliente/?error=access_denied&error_description=%3Cscript%3E"),/cancelada/);
assert.equal(customerOAuthFailure("https://example.test/cliente/?code=secret"),null);
assert.match(customerAuthError({code:"PASSKEY_UNAVAILABLE"}),/Google/);

// Callback nativo rejeita destinos externos, tokens e duplicidade de code.
import {parseGoogleCallback,createGoogleNativeFlow,GOOGLE_CALLBACK} from "./services/customer-google-native.js";
assert.deepEqual(parseGoogleCallback(GOOGLE_CALLBACK+"?code=fixture-code"),{code:"fixture-code"});
for(const url of ["https://auth/callback?code=x",GOOGLE_CALLBACK+"?code=x&code=y",GOOGLE_CALLBACK+"#access_token=x",GOOGLE_CALLBACK+"?access_token=x&code=y","br.com.salaopremium.cliente://other/callback?code=x"])assert.equal(parseGoogleCallback(url),null);
let pending=null,exchanges=0,opened=0;
const user={id:"fixture",identities:[{provider:"google"}]},auth={signInWithOAuth:async()=>({data:{url:"https://qa.example.invalid/auth/v1/authorize?provider=google"}}),getSession:async()=>({data:{session:null}}),exchangeCodeForSession:async()=>{exchanges++;return {data:{session:{user}}}},getUser:async()=>({data:{user}}),signOut:async()=>{}};
const native=createGoogleNativeFlow({auth,storage:{getItem:async()=>pending,setItem:async(k,v)=>{pending=v},removeItem:async()=>{pending=null}},open:async()=>{opened++},origin:"https://qa.example.invalid",now:()=>1000});
assert.equal(await native.receive(GOOGLE_CALLBACK+"?code=fixture"),false);await native.start();assert.equal(opened,1);assert.equal(await native.receive(GOOGLE_CALLBACK+"?code=fixture"),true);assert.equal(await native.receive(GOOGLE_CALLBACK+"?code=fixture"),false);assert.equal(exchanges,1);
console.log("Retorno OAuth nativo: destino, código único, solicitação pendente e identidade verificada aprovados.");

// Um callback de erro/expirado não troca a sessão.
let clock=0,expired=null,used=0;
const expiredFlow=createGoogleNativeFlow({auth:{...auth,exchangeCodeForSession:async()=>{used++;return {data:{session:{user}}}}},storage:{getItem:async()=>expired,setItem:async(k,v)=>{expired=v},removeItem:async()=>{expired=null}},open:async()=>{},origin:"https://qa.example.invalid",now:()=>clock});
await expiredFlow.start();clock=600001;assert.equal(await expiredFlow.receive(GOOGLE_CALLBACK+"?code=fixture"),false);assert.equal(used,0);

// Provedor indisponível não abre navegador nem inicia vinculação.
import {requireGoogleProvider} from "./services/customer-google-availability.js";
const config={base:"https://example.invalid",key:"public-fixture"};
const flags=(google,link)=>async()=>({ok:true,json:async()=>({external:{google},security_manual_linking_enabled:link})});
await assert.rejects(()=>requireGoogleProvider({...config,fetchImpl:flags(false,false)}),/ainda não está disponível/);
await assert.rejects(()=>requireGoogleProvider({...config,link:true,fetchImpl:flags(true,false)}),/ainda não foi liberada/);
await assert.rejects(()=>requireGoogleProvider({...config,fetchImpl:async()=>{throw Error("network")}}),/Confira sua conexão/);
assert.equal(await requireGoogleProvider({...config,link:true,fetchImpl:flags(true,true)}),true);
console.log("Google: configuração desativada, vinculação bloqueada e indisponibilidade tratados.");

// Vínculo web: intenção de uso único, destino confiável e identidade preservada.
import {createGoogleWebLink} from "./services/customer-google-web.js";
let linkIntent=null,linkUrl=null,linkClock=1000;
const webLinkAuth={getUser:async()=>({data:{user}}),linkIdentity:async()=>({data:{url:"https://qa.example.invalid/auth/v1/user/identities/authorize?provider=google"}})};
const webLink=createGoogleWebLink({auth:webLinkAuth,origin:"https://qa.example.invalid",storage:{getItem:()=>linkIntent,setItem:(_k,v)=>{linkIntent=v},removeItem:()=>{linkIntent=null}},navigate:url=>{linkUrl=url},now:()=>linkClock});
await webLink.start(user.id,"https://example.invalid/cliente/");
assert.match(linkUrl,/provider=google/);
assert.equal(webLink.verify(user),user);
assert.equal(linkIntent,null);
await webLink.start(user.id,"https://example.invalid/cliente/");
assert.throws(()=>webLink.verify({id:"other"}),error=>error.code==="CUSTOMER_SESSION_MISMATCH");
await webLink.start(user.id,"https://example.invalid/cliente/");
linkClock+=600001;
assert.throws(()=>webLink.verify(user),error=>error.code==="CUSTOMER_SESSION_MISMATCH");
await assert.rejects(()=>webLink.start("other","https://example.invalid/cliente/"),error=>error.code==="CUSTOMER_SESSION_MISMATCH");
console.log("Vínculo Google web: intenção, identidade e expiração verificadas.");

// O build nunca inclui o endereço do ambiente oposto no módulo de configuração.
const {default: viteConfig}=await import("../vite.config.js");
const isolationPlugin=viteConfig.plugins.find(p=>p.name==="isolated-supabase-config");
const qaHost="https://eaiutjqvyesboldcznyr.supabase.co",prodHost="https://vlifbvzlyzoncefvfgol.supabase.co";
for(const [url,environment,other,qa] of [[qaHost,"qa",prodHost,true],[prodHost,"production",qaHost,false]]){
 isolationPlugin.configResolved({env:{VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture",VITE_QA_BUILD:String(qa)}});
 const transformed=isolationPlugin.transform("","/repo/src/supabase/config.js");
 assert.ok(transformed.code.includes(url));
 assert.ok(transformed.code.includes('SUPABASE_ENVIRONMENT='+JSON.stringify(environment)));
 assert.ok(!transformed.code.includes(other));
}
assert.throws(()=>isolationPlugin.configResolved({env:{VITE_QA_BUILD:"true",VITE_SUPABASE_URL:prodHost,VITE_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_fixture"}}));
console.log("Isolamento de ambientes no build: QA e produção validados.");
