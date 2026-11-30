/** Regressão da experiência Home em Chromium, sem chamadas ao backend. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
const base=process.env.VISUAL_BASE_URL||"http://127.0.0.1:4173",folder="artifacts/professional-visual/customer-home";
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});let cases=0;
try{
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,locale:"pt-BR",timezoneId:"America/Campo_Grande"});
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin!==base)return route.abort();if(u.pathname==="/cliente/home-fixture.html")return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/cliente/styles.css"></head><body><main id="cliente-app" class="client-shell"></main><script type="module" src="/tests/visual/customer-home-fixture.js"></script></body></html>'});return route.continue();});
  await page.goto(base+"/cliente/home-fixture.html");await page.waitForFunction(()=>!!window.homeFixture);
  for(const theme of ["light","dark"]){
   await page.evaluate(theme=>window.homeFixture.show(theme),theme);
   assert.match(await page.locator("h1").textContent(),/Bom dia, Ana/);
   assert.equal(await page.locator(".client-bottom-nav svg").count(),4);
   const input=page.getByRole("searchbox");
   await input.fill("Stu");await input.fill("Studio");await page.waitForFunction(()=>window.homeFixture.queries().length===1);
   assert.equal(await input.inputValue(),"Studio");assert.equal(await input.evaluate(el=>el===document.activeElement),true);
   assert.deepEqual(await page.evaluate(()=>window.homeFixture.queries()),["Studio"]);
   assert.equal(await page.locator("[data-home-directory] .salon-result-card").count(),1);
   await page.getByRole("button",{name:"Ver agenda"}).click();assert.ok((await page.evaluate(()=>window.homeFixture.selected())).includes("home-appointments"));
   await page.getByRole("navigation",{name:"Navegação principal"}).getByRole("button",{name:"Favoritos"}).click();
   assert.ok((await page.evaluate(()=>window.homeFixture.selected())).includes("favorites"));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1),false);assert.deepEqual(errors,[]);
   await page.screenshot({path:folder+"/"+viewport.width+"-"+theme+".png",fullPage:true});cases++;
  }
  await context.close();
 }
}finally{await browser.close();}
console.log(cases+" cenários Home cliente aprovados no Chromium.");
