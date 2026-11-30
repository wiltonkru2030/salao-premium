/** Debounce: último termo, cancelamento da conta e rejeição de callbacks antigos. */
import assert from "node:assert/strict";
import {createHomeSearch} from "./homeSearch.js";
let sequence=0,pending=new Map(),inputs=[],queries=[];
const search=createHomeSearch({onInput:q=>inputs.push(q),onSearch:q=>queries.push(q),schedule:fn=>{const id=++sequence;pending.set(id,fn);return id;},cancelTimer:id=>pending.delete(id)});
search.input("S");const stale=[...pending.values()][0];search.input("Studio");stale();assert.deepEqual(inputs,["S","Studio"]);assert.deepEqual(queries,[]);assert.equal(pending.size,1);
const [id,fn]=[...pending.entries()][0];pending.delete(id);fn();assert.deepEqual(queries,["Studio"]);
search.input("Outra conta");const old=[...pending.values()][0];search.cancel();old();assert.equal(pending.size,0);assert.deepEqual(queries,["Studio"]);
console.log("Busca instantânea: debounce e cancelamento OK");
