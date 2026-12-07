/** Relógio e rede simulados: concorrência local, contexto, inatividade e falha não apagam estado. */
import assert from "node:assert/strict";
import {createVisibleSync} from "./visible-sync.js";
let time=1000,key="a",visible=true,calls=0,commits=0,errors=0,release,fail=false;
const sync=createVisibleSync({getContext:()=>key,eligible:()=>visible,now:()=>time,interval:30,idleMs:8,onError:()=>errors++,refresh:async current=>{calls++;await new Promise(r=>release=r);if(fail)throw Error("offline");if(current())commits++;}});
let job=sync.tick();assert.equal(await sync.tick(),false);assert.equal(calls,1);key="b";release();await job;assert.equal(commits,0);
job=sync.tick();sync.interact();release();await job;assert.equal(commits,0);assert.equal(await sync.tick(),false);
time+=9;job=sync.tick();visible=false;release();await job;assert.equal(commits,0);assert.equal(await sync.tick(),false);
visible=true;job=sync.tick();release();await job;assert.equal(commits,1);assert.equal(await sync.tick(),false);
time+=30;fail=true;job=sync.tick();release();await job;assert.equal(errors,1);time+=30;assert.equal(await sync.tick(),false);
time+=30;fail=false;job=sync.tick();release();await job;assert.equal(commits,2);
console.log("Sincronização visível: isolamento, consulta única, edição e backoff aprovados.");

// A leitura que atravessa uma suspensão/reconexão não pode publicar dados antigos.
time+=30;job=sync.tick();sync.invalidate();release();await job;assert.equal(commits,2);
job=sync.tick();sync.dispose();release();await job;assert.equal(commits,2);assert.equal(await sync.tick(),false);
console.log("Reconexão e descarte de leituras em andamento aprovados.");
