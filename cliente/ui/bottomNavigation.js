/** Navegação principal com SVGs próprios e rotas reais. */
import {customerIcon} from "./customerIcons.js";
const ITEMS=[{id:"home",label:"Início",icon:"home"},{id:"appointments",label:"Agenda",icon:"calendar"},{id:"favorites",label:"Favoritos",icon:"heart"},{id:"profile",label:"Perfil",icon:"user"}];
export function renderBottomNavigation(active,onNavigate){
 const nav=document.createElement("nav");nav.className="client-bottom-nav";nav.setAttribute("aria-label","Navegação principal");
 const selected=["salon-detail","booking","booking-guest-details","booking-guest-ready"].includes(active)?"home":["security","identity-links","loyalty","notifications","notified-coupon","coupon-wallet","customer-settings","privacy"].includes(active)?"profile":active;
 for(const item of ITEMS){const button=document.createElement("button");button.type="button";button.className="nav-item"+(selected===item.id?" active":"");if(selected===item.id)button.setAttribute("aria-current","page");button.innerHTML='<span aria-hidden="true">'+customerIcon(item.icon)+'</span><small>'+item.label+'</small>';button.addEventListener("click",()=>onNavigate(item.id));nav.append(button);}
 return nav;
}
