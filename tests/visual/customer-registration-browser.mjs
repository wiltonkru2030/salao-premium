/** Navegador: formulário real, máscara, erro preservado, envio por clique e Enter, sem Auth externo. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
const base=process.env.VISUAL_BASE_URL||"http://127.0.0.1:4173",folder="artifacts/professional-visual/customer";
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
let cases=0;
try{
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,locale:"pt-BR",timezoneId:"America/Campo_Grande"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
   const url=new URL(route.request().url());if(url.origin!==base)return route.abort();
   if(url.pathname==="/cliente/registration-fixture.html")return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/cliente/styles.css"></head><body><div id="cliente-app"></div><script type="module" src="/tests/visual/customer-registration-fixture.js"></script></body></html>'});
   return route.continue();
  });
  await page.goto(base+"/cliente/registration-fixture.html");await page.waitForFunction(()=>!!window.customerRegistrationFixture);
  for(const theme of ["light","dark"]){
   await page.evaluate(theme=>window.customerRegistrationFixture.show("login",theme),theme);
   await page.getByRole("button",{name:"Criar cadastro"}).click();
   const name=page.locator("[name=fullName]"),phone=page.locator("[name=phone]"),birth=page.locator("[name=birthDate]"),submit=page.getByRole("button",{name:"Concluir cadastro"});
   await name.fill("Ana Maria QA");await phone.fill("67999991234");
   assert.equal(await phone.inputValue(),"(67) 99999-1234");
   await submit.click();assert.match(await page.locator("[data-notice]").textContent(),/nascimento/);
   assert.equal(await name.inputValue(),"Ana Maria QA");assert.equal(await phone.inputValue(),"(67) 99999-1234");
   await birth.fill("2000-02-29");await name.press("Enter");
   assert.equal(await page.locator("[data-notice]").textContent(),"Cadastro concluído");
   const result=await page.evaluate(()=>window.customerRegistrationFixture.state);
   assert.equal(result.submits,2);assert.equal(result.saved.phoneE164,"+5567999991234");assert.equal(result.saved.birthDate,"2000-02-29");
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1);
   assert.equal(overflow,false);assert.deepEqual(errors,[]);
   await page.screenshot({path:folder+"/"+viewport.width+"-"+theme+".png",fullPage:true});cases++;
  }
  await context.close();
 }
}finally{await browser.close();}
console.log(cases+" cenários de cadastro cliente aprovados no Chromium.");
