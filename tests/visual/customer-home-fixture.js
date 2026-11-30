/** Fixture de navegador da Home: views, CSS e debounce reais; sem sessão ou dados privados. */
import {renderHomeView,renderHomeDirectory} from "../../cliente/ui/homeView.js";
import {renderClientShell} from "../../cliente/ui/clientShell.js";
import {renderBottomNavigation} from "../../cliente/ui/bottomNavigation.js";
import {createHomeSearch} from "../../cliente/ui/homeSearch.js";
const root=document.querySelector("#cliente-app");
const salon={display_name:"Studio QA",branch_name:"Centro",city:"Três Lagoas",state:"MS",slug:"studio-qa",branch_id:"branch-qa",org_id:"org-qa"};
let queries=[],search,selected=[];
function show(theme){
 search?.cancel();queries=[];selected=[];document.documentElement.dataset.theme=theme;
 root.innerHTML=renderClientShell(renderHomeView({fullName:"Ana Maria QA",now:new Date(2026,10,30,8),locationLabel:"Três Lagoas",city:"Três Lagoas",salons:[salon],highlights:{next:{service_name:"Corte QA",salon_name:"Studio QA",starts_at:"2026-12-01T12:00:00Z"},favorites:[salon],offerNotices:[{id:"notice-qa",title:"Novo cupom disponível"}]}}),3);
 root.querySelector("[data-bottom-nav]").append(renderBottomNavigation("home",id=>selected.push(id)));
 search=createHomeSearch({onInput:()=>{root.querySelector("[data-home-directory]").innerHTML=renderHomeDirectory({loading:true});},onSearch:q=>{queries.push(q);root.querySelector("[data-home-directory]").innerHTML=renderHomeDirectory({salons:q.toLowerCase().includes("studio")?[salon]:[]});}});
}
root.addEventListener("input",e=>{if(e.target.matches("[data-salon-search] input"))search.input(e.target.value);});
root.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(b)selected.push(b.dataset.action);});
root.addEventListener("submit",e=>e.preventDefault());
window.homeFixture={show,queries:()=>queries,selected:()=>selected};
