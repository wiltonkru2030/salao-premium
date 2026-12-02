/** Regressão de superfícies e controles de todas as páginas da cliente no Chromium. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {mkdir} from "node:fs/promises";
const base=process.env.VISUAL_BASE_URL||"http://127.0.0.1:4173",folder="artifacts/professional-visual/customer-pages";
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});let cases=0;
try{
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:1440,height:900}]){
 const context=await browser.newContext({viewport,locale:"pt-BR",timezoneId:"America/Campo_Grande"});
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const u=new URL(route.request().url());if(u.origin!==base)return route.abort();if(u.pathname==="/cliente/pages-fixture.html")return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/cliente/styles.css"></head><body><main id="cliente-app" class="client-shell"></main><script type="module" src="/tests/visual/customer-pages-fixture.js"></script></body></html>'});return route.continue();});
 await page.goto(base+"/cliente/pages-fixture.html");await page.waitForFunction(()=>!!window.customerPagesFixture);
 const {routes,guest}=await page.evaluate(()=>({routes:window.customerPagesFixture.routes,guest:window.customerPagesFixture.guest}));
 for(const theme of ["light","dark"])for(const route of routes){
  await page.evaluate(({route,theme})=>window.customerPagesFixture.show(route,theme),{route,theme});
  const label=viewport.width+" "+theme+" "+route;
  assert.equal(await page.locator("h1").count(),1,label+" título");
  assert.equal(await page.locator("[data-platform-theme-toggle]").count(),guest.includes(route)?0:1,label+" tema");
  assert.equal(await page.locator(".client-bottom-nav").count(),guest.includes(route)?0:1,label+" navegação");
  const metrics=await page.evaluate(()=>{
    const probe=document.createElement("span");probe.style.backgroundColor="var(--color-surface)";probe.style.color="var(--color-text)";document.body.append(probe);
    const surface=getComputedStyle(probe).backgroundColor,ink=getComputedStyle(probe).color;probe.remove();
    const visible=e=>e.getClientRects().length>0;
    const controls=[...document.querySelectorAll("#cliente-app :is(input,select,textarea):not([type=hidden],[type=checkbox],[type=radio],[type=range],[type=color],[type=file])")].filter(visible);
    const buttons=[...document.querySelectorAll("#cliente-app :is(.client-button,.slot-option,.icon-button,.sp-theme-toggle,.settings-row)")].filter(visible);
    return {overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,controls:controls.filter(e=>{const css=getComputedStyle(e);return (!e.readOnly&&css.backgroundColor!==surface)||css.color!==ink||e.getBoundingClientRect().height<44;}).map(e=>e.name||e.id),small:buttons.filter(e=>e.getBoundingClientRect().height<43.5).map(e=>e.textContent||e.getAttribute("aria-label"))};
  });
  assert.equal(metrics.overflow,false,label+" overflow");assert.deepEqual(metrics.controls,[],label+" superfícies");assert.deepEqual(metrics.small,[],label+" alvo de toque");assert.deepEqual(errors,[],label+" JS");
  if(route==="enrollment"){
   assert.equal(await page.locator("[data-otp-protected]").isVisible(),false,label+" PIN oculto antes do envio");
   await page.locator("#enroll-phone").fill("67999991234");
   await page.evaluate(()=>window.customerOtpFixture.send());
   assert.equal(await page.locator("[data-otp-protected]").isVisible(),true,label+" PIN após solicitação");
   assert.equal(await page.locator("[data-otp-send]").isDisabled(),true,label+" bloqueio");
   assert.match(await page.locator("[data-otp-send]").textContent(),/01:00/);
   await page.evaluate(()=>window.customerOtpFixture.advance(59000));
   assert.match(await page.locator("[data-otp-send]").textContent(),/00:01/);
   await page.evaluate(()=>window.customerOtpFixture.advance(1000));
   assert.equal(await page.locator("[data-otp-send]").isEnabled(),true,label+" reenvio liberado");
   await page.evaluate(()=>window.customerOtpFixture.advance(540000));
   assert.equal(await page.locator("[data-otp-protected]").isVisible(),false,label+" expiração");
   await page.evaluate(()=>window.customerOtpFixture.reject(1800));
   assert.match(await page.locator("[data-otp-send]").textContent(),/30:00/);
   assert.equal(await page.locator("[data-otp-send]").isDisabled(),true);
   assert.match(await page.locator("[data-otp-wait]").textContent(),/Limite temporário/);
   await page.evaluate(()=>window.customerOtpFixture.advance(1800000));
   assert.equal(await page.locator("[data-otp-send]").isEnabled(),true);
   await page.evaluate(()=>window.customerOtpFixture.send(2400));
   assert.match(await page.locator("[data-otp-send]").textContent(),/40:00/);
   await page.evaluate(()=>window.customerOtpFixture.advance(600000));
   assert.equal(await page.locator("[data-otp-protected]").isVisible(),false);
   assert.match(await page.locator("[data-otp-send]").textContent(),/30:00/);
   // O próximo cenário começa com o relógio fora do bloqueio simulado.
   await page.evaluate(()=>window.customerOtpFixture.advance(1800000));
  }
  if(route==="registration-error")assert.equal(await page.locator(".customer-entry-brand").count(),1,label+" identidade na falha de cadastro");
  if(route==="notifications-error"){assert.match(await page.locator("[role=alert]").textContent(),/temporariamente indisponível/);assert.equal(await page.getByRole("button",{name:"Tentar novamente"}).count(),1);assert.doesNotMatch(await page.locator("[role=alert]").textContent(),/permission denied/);}
  if(route==="notifications-loading")assert.equal(await page.locator(".empty-state[role=status]").count(),1);
  if(route==="login"){
   await page.evaluate(()=>window.customerPagesFixture.notice());
   assert.match(await page.locator("[data-notice]").textContent(),/Confira o código/);
   assert.equal(await page.locator("[data-notice]").getAttribute("role"),"alert");
  }
  if(route==="profile"){
   await page.evaluate(()=>{window.confirmResult=null;window.customerPagesFixture.confirm();});
   const modal=page.locator(".customer-confirm-dialog");await modal.waitFor();
   assert.equal(await modal.getByRole("button",{name:"Voltar",exact:true}).evaluate(e=>e===document.activeElement),true);
   await modal.getByRole("button",{name:"Voltar",exact:true}).click();await page.waitForFunction(()=>window.confirmResult===false);
   await page.evaluate(()=>{window.confirmResult=null;window.customerPagesFixture.confirm();});
   await modal.getByRole("button",{name:"Cancelar horário",exact:true}).click();await page.waitForFunction(()=>window.confirmResult===true);
  }
  if(route==="home"){
   // Simula os insets do Android injetados pelo SystemBars em WebViews antigas.
   await page.evaluate(()=>{document.documentElement.style.setProperty("--safe-area-inset-top","32px");document.documentElement.style.setProperty("--safe-area-inset-bottom","24px");});
   const header=page.locator(".app-header"),nav=page.locator(".client-bottom-nav");
   const first=await header.boundingBox(),bottom=await nav.boundingBox();
   assert.ok(first&&first.y===0&&first.height>=100,label+" cabeçalho respeita status bar");
   assert.ok(bottom&&Math.abs(bottom.y+bottom.height-viewport.height)<3&&bottom.height>=90,label+" menu respeita barra inferior");
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   const scrolled=await header.boundingBox(),fixed=await nav.boundingBox();
   assert.ok(scrolled&&Math.abs(scrolled.y-first.y)<3,label+" cabeçalho persistente");
   assert.ok(fixed&&Math.abs(fixed.y-bottom.y)<3,label+" menu persistente");
   await page.evaluate(()=>{document.documentElement.style.removeProperty("--safe-area-inset-top");document.documentElement.style.removeProperty("--safe-area-inset-bottom");window.scrollTo(0,0);});
  }
  if(route==="home"&&viewport.width<481){
   // Simula recorte/status bar e navegação Android mesmo no Chromium desktop.
   await page.evaluate(()=>{
    document.documentElement.style.setProperty("--safe-area-inset-top","32px");
    document.documentElement.style.setProperty("--safe-area-inset-bottom","24px");
    const spacer=document.createElement("div");spacer.dataset.safeAreaTest="";spacer.style.height="1200px";document.querySelector(".client-app-shell main").append(spacer);
    window.scrollTo(0,0);
   });
   const header=page.locator(".app-header"),nav=page.locator(".client-bottom-nav");
   const before=await header.boundingBox();
   await page.evaluate(()=>window.scrollTo(0,500));
   await page.waitForFunction(()=>window.scrollY>100);
   const after=await header.boundingBox(),footer=await nav.boundingBox(),brand=await header.locator(".compact-brand").boundingBox(),bell=await header.locator(".client-notification-bell").boundingBox(),navItem=await nav.locator(".nav-item").first().boundingBox();
   assert.ok(before&&after&&Math.abs(before.y-after.y)<2&&Math.abs(after.y)<2,label+" cabeçalho fixo");
   assert.ok(brand&&bell&&brand.y>=32&&bell.y>=32,label+" status bar livre");
   assert.ok(footer&&Math.abs(footer.y+footer.height-viewport.height)<2,label+" menu fixo");
   assert.ok(navItem&&navItem.y+navItem.height<=viewport.height-24,label+" barra Android livre");
   await page.evaluate(()=>{document.querySelector("[data-safe-area-test]")?.remove();document.documentElement.style.removeProperty("--safe-area-inset-top");document.documentElement.style.removeProperty("--safe-area-inset-bottom");window.scrollTo(0,0);});
  }
  if(route==="home"&&viewport.width<481){
   await page.evaluate(()=>{
    document.documentElement.dataset.customerNative="android";
    const main=document.querySelector(".client-app-shell>main");
    const spacer=document.createElement("div");spacer.style.height="1400px";spacer.dataset.nativeTest="";main.append(spacer);
   });
   const before=await page.locator(".app-header").boundingBox(),navBefore=await page.locator(".client-bottom-nav").boundingBox();
   await page.locator(".client-app-shell>main").evaluate(e=>e.scrollTop=500);
   assert.ok(await page.locator(".client-app-shell>main").evaluate(e=>e.scrollTop)>100,label+" somente centro rola");
   assert.equal(await page.evaluate(()=>window.scrollY),0,label+" documento imóvel");
   assert.deepEqual(await page.locator(".app-header").boundingBox(),before,label+" cabeçalho nativo imóvel");
   assert.deepEqual(await page.locator(".client-bottom-nav").boundingBox(),navBefore,label+" menu nativo imóvel");
   await page.evaluate(()=>{delete document.documentElement.dataset.customerNative;document.querySelector("[data-native-test]")?.remove();});
  }
  if(route==="booking"){
   const footer=page.locator(".booking-fixed-footer");
   assert.equal(await footer.count(),1,label+" confirmação única");
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
   const bounds=await footer.boundingBox();
   assert.ok(bounds&&Math.abs(bounds.y+bounds.height-viewport.height)<3,label+" rodapé fixo");
  }
  if(route==="salon-detail")assert.equal(await page.locator("[data-action=create-hold]").count(),0,label+" vitrine sem reserva");
  if(route==="booking-guest-details"){assert.equal(await page.locator('[name=guestPhone]').count(),1);assert.equal(await page.locator(".booking-step").count(),0);}
  if(route==="booking-guest-ready")assert.equal(await page.locator(".booking-fixed-footer").count(),0,label+" confirmação somente após selecionar horário");
  if(viewport.width===390)await page.screenshot({path:folder+"/"+route+"-"+theme+".png",fullPage:true});
  cases++;
 }
 await context.close();
 }
}finally{await browser.close();}
console.log(cases+" cenários de páginas da cliente aprovados.");
