/** Smoke real do endereço público QA em contexto novo, sem login nem dados privados. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {appendFileSync} from "node:fs";
const live=Boolean(process.env.LIVE_URL);
const origin=new URL(live?process.env.LIVE_URL:process.env.QA_PREVIEW_URL||"");
assert.equal(origin.protocol,"https:");
if(live)assert.equal(origin.origin,"https://salao-premium.web.app");else assert.match(origin.hostname,/^salao-premium--professional-qa-[a-z0-9-]+\.web\.app$/);
const url=new URL("/cliente/",origin).href;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},locale:"pt-BR"});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const failed=[];page.on("requestfailed",r=>{if(r.resourceType()==="script")failed.push(new URL(r.url()).origin+" "+r.failure()?.errorText);});
 const response=await page.goto(url,{waitUntil:"domcontentloaded",timeout:45000});
 assert.ok(response?.ok(),"HTTP cliente "+response?.status());
 try{await page.getByRole("button",{name:"Continuar com Google",exact:true}).waitFor({state:"visible",timeout:45000});}
 catch{throw new Error("Login cliente não abriu; página: "+(await page.locator("#cliente-app").innerText()).slice(0,400)+"; JS: "+errors.join("; ")+"; scripts: "+failed.join("; "));}
 assert.equal(await page.getByRole("button",{name:"Criar cadastro",exact:true}).count(),1);
 assert.deepEqual(errors,[]);
 console.log("CUSTOMER_LOGIN_VERIFIED="+url);
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"App Cliente: login aberto no Chromium, sem autenticação: "+url+"\n");
}finally{await browser.close();}
