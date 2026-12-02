/** Smoke live: compara artefatos públicos do build sem autenticar ou alterar dados. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setTimeout as delay} from "node:timers/promises";
const origin=new URL(process.env.LIVE_URL||"");
assert.equal(origin.origin,"https://salao-premium.web.app");
assert.equal(origin.pathname,"/");
const entries=["/index.html","/cliente/index.html","/professional/index.html","/professional/sw.js","/professional/manifest.webmanifest","/professional/notification-icon.webp","/professional/notification-badge.png"];
const routeEntries={
 "/":"/index.html",
 "/painel/":"/painel/index.html",
 "/painel/login":"/painel/index.html",
 "/painel/cadastro-salao":"/painel/index.html",
 "/painel/redefinir-senha":"/painel/index.html",
 "/cliente/":"/cliente/index.html",
 "/cliente/cadastro":"/cliente/index.html",
 "/cliente/redefinir-senha":"/cliente/index.html",
 "/profissional/":"/professional/index.html",
 "/profissional/redefinir-senha":"/professional/index.html",
 "/professional/":"/professional/index.html"
};
async function check(path, file=path){
 const response=await fetch(new URL(path,origin),{redirect:"error",signal:AbortSignal.timeout(20000),headers:{"Cache-Control":"no-cache"}});
 assert.ok(response.ok,path+" HTTP "+response.status);
 if(path.endsWith(".webp"))assert.match(response.headers.get("content-type")||"",/image\/webp/);
 if(path.endsWith(".png"))assert.match(response.headers.get("content-type")||"",/image\/png/);
 const bytes=Buffer.from(await response.arrayBuffer());
 assert.deepEqual(bytes,readFileSync("dist"+file),"Versão diferente: "+path);
 if(file.endsWith(".html")){
  const script=bytes.toString("utf8").match(/<script\b[^>]*\bsrc=["']([^"']+\.js)["']/i)?.[1];
  assert.ok(script,"Entrada JS ausente: "+path);
  const asset=new URL(script,new URL(path,origin));
  assert.equal(asset.origin,origin.origin);
  const js=await fetch(asset,{redirect:"error",signal:AbortSignal.timeout(20000)});
  assert.ok(js.ok);
  assert.deepEqual(Buffer.from(await js.arrayBuffer()),readFileSync("dist"+asset.pathname),"JS diferente: "+asset.pathname);
 }
}
for(let attempt=0;;attempt++){
 try{for(const path of entries)await check(path);for(const [path,file] of Object.entries(routeEntries))await check(path,file);break;}
 catch(error){if(attempt>=7)throw error;console.log("Aguardando propagação do build live: tentativa "+(attempt+1));await delay(5000);}
}
console.log("LIVE_HOSTING_VERIFIED="+origin.href);
