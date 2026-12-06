/** Interface de movimentação de estoque vinculada ao snapshot atual do catálogo. */
import {esc} from "../../utils.js";
import {prepareStockMovement,adjustStock,readStockHistory} from "./stock.service.js";
const bound=new WeakSet();
export function bindStockEvents({host,client,productPageState,getContextKey,canManage,toast,reportError,refresh}){
 if(bound.has(host))return;
 bound.add(host);
 host.addEventListener("click",async event=>{
  const trigger=event.target.closest("[data-stock-product]");
  const dialog=host.querySelector("#stock-movement-modal");
  if(!dialog)return;
  if(event.target.closest("[data-close-stock]")||event.target===dialog){if(!dialog.querySelector("form").dataset.busy)dialog.close();return;}
  if(!trigger)return;
  const snapshot=productPageState.current(host,getContextKey());
  const product=snapshot?.rows.find(p=>p.id===trigger.dataset.stockProduct);
  if(!product||snapshot.pending||dialog.open)return;
  const form=dialog.querySelector("form");
  form.reset();form.elements.product_id.value=product.id;
  dialog.querySelector("[data-stock-name]").textContent=product.name;
  dialog.querySelector("[data-stock-balance]").textContent=Number(product.stock_quantity).toLocaleString("pt-BR");
  form.hidden=!canManage()||!product.active;
  const history=dialog.querySelector("[data-stock-history]");
  history.textContent="Carregando histórico…";dialog.showModal();
  try{
   const rows=await readStockHistory({client,orgId:snapshot.orgId,productId:product.id});
   if(!dialog.open||form.elements.product_id.value!==product.id||!productPageState.isCurrent(host,snapshot,getContextKey()))return;
   history.innerHTML=rows.map(row=>'<div class="setting-row"><span><b>'+esc(({in:"Entrada",out:"Saída",adjustment:"Ajuste"})[row.movement_type]||"Movimentação")+'</b><small>'+esc(row.reason||"")+' · '+esc(new Date(row.created_at).toLocaleString("pt-BR"))+'</small></span><b>'+esc(Number(row.quantity).toLocaleString("pt-BR"))+'</b></div>').join("")||'<p class="muted">Nenhuma movimentação registrada.</p>';
  }catch(error){if(dialog.open&&form.elements.product_id.value===product.id&&productPageState.isCurrent(host,snapshot,getContextKey()))history.textContent="Não foi possível carregar o histórico.";}
 });
 host.addEventListener("submit",async event=>{
  const form=event.target;
  if(!form.matches("#stock-movement-form"))return;
  event.preventDefault();
  const snapshot=productPageState.current(host,getContextKey()),button=form.querySelector('[type="submit"]');
  if(!snapshot||snapshot.pending||!canManage()||button.disabled||!form.reportValidity())return;
  const values=new FormData(form),product=snapshot.rows.find(p=>p.id===values.get("product_id"));
  const input={product,type:values.get("movement_type"),quantity:values.get("quantity"),reason:values.get("reason")};
  let preview;
  try{preview=prepareStockMovement(input);}catch(error){toast(error.message,{kind:"error"});return;}
  if(!window.confirm("Confirmar movimentação de "+product.name+"? Saldo previsto: "+preview.next.toLocaleString("pt-BR")+". O banco confere o saldo atual."))return;
  if(!productPageState.isCurrent(host,snapshot,getContextKey()))return;
  snapshot.pending=true;form.dataset.busy="true";button.disabled=true;
  try{
   const balance=await adjustStock({client,...input});
   if(productPageState.isCurrent(host,snapshot,getContextKey())){toast("Movimentação registrada. Saldo: "+balance.toLocaleString("pt-BR"),{kind:"success"});await refresh();}
  }catch(error){if(productPageState.isCurrent(host,snapshot,getContextKey())){reportError(error,{context:"Estoque > registrar movimentação"});await refresh();}}
  finally{snapshot.pending=false;delete form.dataset.busy;if(button.isConnected)button.disabled=false;}
 });
}
