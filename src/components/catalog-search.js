/** Filtro local de cadastros já autorizados pelo servidor. Não consulta outras unidades. */
import {esc} from "../utils.js";
const bound=new WeakSet();
export const normalizeCatalogSearch=value=>String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR").trim();
export function matchesCatalogSearch({text="",active},query="",status="all"){
 if(status!=="all"&&String(active)!==status)return false;
 const term=normalizeCatalogSearch(query);
 if(!term)return true;
 if(normalizeCatalogSearch(text).includes(term))return true;
 const digits=term.replace(/\D/g,"");
 return /^[+()\d.\s-]+$/.test(term)&&digits.length>=2&&String(text).replace(/\D/g,"").includes(digits);
}
export function renderCatalogSearch(label,count){
 return '<div class="sp-catalog-search list-toolbar"><label class="search-box"><span aria-hidden="true">⌕</span><input type="search" data-catalog-query aria-label="'+esc(label)+'" placeholder="'+esc(label)+'" autocomplete="off"></label><select class="field" data-catalog-status aria-label="Filtrar situação"><option value="all">Todos</option><option value="true">Ativos</option><option value="false">Inativos</option></select><span class="result-count" data-catalog-count role="status">'+Number(count)+' registro(s)</span></div><p class="empty-state" data-catalog-empty hidden>Nenhum registro corresponde à pesquisa.</p>';
}
export function bindCatalogSearch(host){
 if(!host||bound.has(host))return;
 bound.add(host);
 const filter=()=>{
  const query=host.querySelector("[data-catalog-query]"),status=host.querySelector("[data-catalog-status]");
  if(!query||!status)return;
  const rows=[...host.querySelectorAll("[data-catalog-row]")];
  let visible=0;
  for(const row of rows){
   row.hidden=!matchesCatalogSearch({text:row.dataset.catalogText,active:row.dataset.catalogActive},query.value,status.value);
   if(!row.hidden)visible++;
  }
  const count=host.querySelector("[data-catalog-count]");
  if(count)count.textContent=visible+" de "+rows.length+" registro(s)";
  const empty=host.querySelector("[data-catalog-empty]");
  if(empty)empty.hidden=visible!==0||rows.length===0;
 };
 host.addEventListener("input",event=>{if(event.target.matches("[data-catalog-query]"))filter();});
 host.addEventListener("change",event=>{if(event.target.matches("[data-catalog-status]"))filter();});
}
