/** Confirmação modal acessível, com cancelamento seguro e sem HTML externo. */
export function askCustomerConfirmation({title="Confirmar ação",message,confirmLabel="Confirmar",cancelLabel="Voltar",danger=false,doc=document}={}){
 return new Promise(resolve=>{
  const previous=doc.activeElement,dialog=doc.createElement("dialog");dialog.className="customer-confirm-dialog";dialog.setAttribute("aria-labelledby","customer-confirm-title");dialog.setAttribute("aria-describedby","customer-confirm-copy");
  const heading=doc.createElement("h2");heading.id="customer-confirm-title";heading.textContent=title;
  const copy=doc.createElement("p");copy.id="customer-confirm-copy";copy.textContent=message||"Deseja continuar?";
  const actions=doc.createElement("div");actions.className="customer-dialog-actions";
  const cancel=doc.createElement("button");cancel.type="button";cancel.className="client-button";cancel.textContent=cancelLabel;
  const confirm=doc.createElement("button");confirm.type="button";confirm.className="client-button "+(danger?"customer-danger-button":"primary");confirm.textContent=confirmLabel;
  actions.append(cancel,confirm);dialog.append(heading,copy,actions);doc.body.append(dialog);
  let accepted=false,settled=false;
  const finish=()=>{if(settled)return;settled=true;dialog.remove();if(previous?.isConnected&&!previous.disabled)previous.focus({preventScroll:true});resolve(accepted);};
  cancel.addEventListener("click",()=>dialog.close());confirm.addEventListener("click",()=>{accepted=true;dialog.close();});
  dialog.addEventListener("close",finish,{once:true});dialog.addEventListener("cancel",event=>{event.preventDefault();dialog.close();});
  try{dialog.showModal();cancel.focus();}catch{finish();}
 });
}
