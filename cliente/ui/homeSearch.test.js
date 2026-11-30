import assert from "node:assert/strict";import {createHomeSearch} from "./homeSearch.js";
let sequence=0,pending=new Map(),inputs=[],queries=[];
const search=createHomeSearch({onInput:q=>inputs.push(q),onSearch:q=>queries.push(q),schedule:fn=>{const id=++sequence;pending.set(id,fn);return id;},cancelTimer:id=>pending.delete(id)});
search.input("S");search.input("Studio");assert.deepEqual(inputs,["S","Studio"]);assert.equal(pending.size,1);[...pending.values()][0]();assert.deepEqual(queries,["Studio"]);search.input("Outra conta");search.cancel();assert.equal(pending.size,1); // fake timer já executado permanece no mapa; o timer pendente foi removido
console.log("Busca instantânea: debounce e cancelamento OK");
