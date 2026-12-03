/** Fluxo real em navegador QA. Usa apenas identidade fictícia, sem imprimir tokens ou chave. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {randomBytes} from "node:crypto";
const base=process.env.VISUAL_BASE_URL||"http://127.0.0.1:4173";
assert.equal(base,"http://127.0.0.1:4173");
const run=String(process.env.GITHUB_RUN_ID||Date.now())+String(process.env.GITHUB_RUN_ATTEMPT||"1");
const phone="999"+String(Number(run.slice(-8))).padStart(8,"0");
const name="QA PIN Browser "+run;
const pin="0284",newPin="6842";
// O teste legado não pode enviar OTP real a números fictícios. Com WhatsApp ativo,
 // o contrato visual de OTP roda com transporte simulado; entrega real é teste manual.
 const status=await fetch("https://eaiutjqvyesboldcznyr.supabase.co/functions/v1/customer-pin-access",{method:"POST",headers:{"Content-Type":"application/json",apikey:"sb_publishable_wewwCre-CzGgHXLsQtK8fg_qsUpXJmr",Origin:base},body:JSON.stringify({kind:"otp_status"})});
 if(!status.ok)throw new Error("Falha ao consultar status de OTP");
 if((await status.json()).enabled){console.log("OTP ativo: teste real legado não executado; sem envio a número fictício.");process.exit(0);}
 const browser=await chromium.launch({headless:true});
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR"});
let errors=[],http=[];
const page=await ctx.newPage();
function observe(p){
 p.on("pageerror",e=>errors.push(e.name));
 p.on("response",response=>{const u=new URL(response.url());if(u.hostname==="eaiutjqvyesboldcznyr.supabase.co")http.push({path:u.pathname,status:response.status()});});
 p.on("requestfailed",request=>{const u=new URL(request.url());if(u.hostname==="eaiutjqvyesboldcznyr.supabase.co")http.push({path:u.pathname,status:"failed"});});
}
observe(page);
const form=()=>page.locator("form[data-pin-login-form]");
async function fillPin(p,kind,value){const fields=p.locator('[data-pin-group="'+kind+'"] input:not(:disabled)');assert.equal(await fields.count(),value.length);for(let i=0;i<value.length;i++)await fields.nth(i).fill(value[i]);}
async function login(p,code){await p.locator("[data-pin-login-form] [name=phone]").fill(phone);await fillPin(p,"pin",code);await p.getByRole("button",{name:"Entrar",exact:true}).click();}
async function signedIn(p){await p.locator(".client-bottom-nav").waitFor({timeout:45000});}
async function signOut(p){await p.locator(".client-bottom-nav").getByRole("button",{name:"Perfil"}).click();await p.locator('[data-action="sign-out"]').click();await p.locator("[data-pin-login-form]").waitFor({timeout:45000});}
try{
 await page.goto(base+"/cliente/");
 await form().waitFor({timeout:45000});
 assert.equal(await form().locator("button[type=submit]").isEnabled(),true);
 await page.getByRole("button",{name:"Criar cadastro",exact:true}).click();
 await page.locator("#enroll-name").fill(name);await page.locator("#enroll-phone").fill(phone);await page.locator("#enroll-birth").fill("2000-02-29");
 await fillPin(page,"pin",pin);await fillPin(page,"confirmation",pin);
 await page.locator("[data-enrollment-form] button[type=submit]").click();
 const dialog=page.locator(".customer-recovery-dialog");await dialog.waitFor({timeout:45000});
 const proof=await dialog.locator("code").innerText();assert.equal(/^[A-Za-z0-9_-]{43}$/.test(proof),true);
 await dialog.getByRole("button",{name:"Guardei a chave"}).click();await signedIn(page);
 await page.reload();await signedIn(page);
 await page.locator(".client-bottom-nav").getByRole("button",{name:"Perfil"}).click();
 assert.equal(await page.locator("#customer-profile-name").inputValue(),name);
 await signOut(page);await login(page,pin);await signedIn(page);await signOut(page);
 const other=await browser.newContext({viewport:{width:390,height:844},locale:"pt-BR"});
 try{
  const p=await other.newPage();p.on("pageerror",e=>errors.push(e.name));
  await p.goto(base+"/cliente/");await p.getByRole("button",{name:"Esqueci meu PIN",exact:true}).click();
  await p.locator("#recover-phone").fill(phone);await p.locator("#recover-proof").fill(proof);
  await fillPin(p,"pin",newPin);await fillPin(p,"confirmation",newPin);
  await p.locator("[data-pin-recovery-form] button[type=submit]").click();
  const d=p.locator(".customer-recovery-dialog");await d.waitFor({timeout:45000});
  assert.equal(/^[A-Za-z0-9_-]{43}$/.test(await d.locator("code").innerText()),true);
  await d.getByRole("button",{name:"Guardei a chave"}).click();await signedIn(p);await signOut(p);
  await login(p,newPin);await signedIn(p);
 }finally{await other.close();}
 assert.deepEqual(errors,[]);
 console.log("QA navegador: cadastro, sessão após reload, saída, login PIN e recuperação em outro contexto aprovados.");
}catch(error){
 // Diagnóstico sanitizado: não ler campos, tokens, chaves, URLs completas ou conteúdo de respostas.
 const state=await page.evaluate(()=>({login:!!document.querySelector("[data-pin-login-form]"),enroll:!!document.querySelector("[data-enrollment-form]"),registration:!!document.querySelector("[data-registration-form]"),sessionRetry:!!document.querySelector('[data-action="retry-customer-session"]'),nav:!!document.querySelector(".client-bottom-nav"),dialog:!!document.querySelector(".customer-recovery-dialog"),noticeVisible:[...document.querySelectorAll("[data-notice]")].some(e=>!e.hidden&&!!e.textContent.trim())})).catch(()=>null);
 console.log("QA diagnóstico",JSON.stringify({state,http,errors}));
 throw error;
}finally{await ctx.close();await browser.close();}
