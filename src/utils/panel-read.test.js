/** Testes sem navegador: leitura silenciosa não invalida ação financeira nem troca de host. */
import assert from "node:assert/strict";
import {beginPanelRead,commitPanelMarkup,panelOperationPending} from "./panel-read.js";
const host={isConnected:true,dataset:{},innerHTML:"",querySelector:()=>null};
const initial=beginPanelRead(host);assert.equal(panelOperationPending(host),true);assert.equal(beginPanelRead(host,{silent:true}),null);assert.equal(initial.current(),true);initial.finish();
let allowed=true;
const silent=beginPanelRead(host,{silent:true,canCommit:()=>allowed});
assert.equal(host.dataset.panelRequest,"1");assert.equal(silent.current(),true);
assert.equal(commitPanelMarkup(host,"<b>R$ 100</b>"),true);
host.innerHTML+=" filtro";
assert.equal(commitPanelMarkup(host,"<b>R$ 100</b>",{silent:true}),false);assert.match(host.innerHTML,/filtro/);
allowed=false;assert.equal(silent.current(),false);allowed=true;
const newer=beginPanelRead(host);assert.equal(silent.current(),false);silent.finish();assert.equal(panelOperationPending(host),true);newer.finish();
assert.equal(commitPanelMarkup(host,"<b>R$ 100</b>",{silent:true}),true,"Recupera a página após falha de carregamento explícito.");
const second=beginPanelRead(host,{silent:true});host.isConnected=false;assert.equal(second.current(),false);
host.isConnected=true;host.querySelector=()=>({disabled:true});assert.equal(panelOperationPending(host),true);
console.log("Leituras financeiras: edição, versões, conteúdo e operações protegidos.");
