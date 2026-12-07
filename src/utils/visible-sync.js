/** Atualização visível e conservadora: uma consulta por vez, contexto e interação revalidados antes de aplicar.
 * Não abre canais, não grava dados e não importa clientes Supabase.
 */
export function createVisibleSync({getContext,eligible,refresh,now=Date.now,interval=30000,idleMs=8000,onError=()=>{},onSuccess=()=>{}}){
 let running=false,revision=0,lastInteraction=-Infinity,nextAt=0,previous=null,disposed=false;
 function invalidate(){revision++;nextAt=0;}
 function dispose(){disposed=true;invalidate();}
 function interact(){revision++;lastInteraction=now();}
 async function tick(){
  const context=getContext();
  if(disposed||!context||!eligible()||running||now()-lastInteraction<idleMs)return false;
  if(context!==previous){previous=context;nextAt=0;}
  if(now()<nextAt)return false;
  running=true;const ticket=revision;
  const current=()=>!disposed&&ticket===revision&&context===getContext()&&eligible();
  try{
   await refresh(current,context);
   if(current()){nextAt=now()+interval;onSuccess();}
   return true;
  }catch(error){if(current()){nextAt=now()+interval*2;onError(error);}return false;}
  finally{running=false;}
 }
 return {tick,interact,invalidate,dispose};
}
/** Formulário em foco ou alterado, painel de detalhes aberto e seleção de texto impedem remonte. */
export function hasActiveEdit(root,doc=root?.ownerDocument){
 if(!root||!doc||root.isConnected===false)return true;
 if(root.contains(doc.activeElement)&&doc.activeElement?.matches?.("input,textarea,select,[contenteditable=true]"))return true;
 if(root.querySelector("dialog[open],details[open],[contenteditable=true]:focus"))return true;
 if(doc.getSelection?.()?.toString()&&root.contains(doc.getSelection()?.anchorNode))return true;
 return [...root.querySelectorAll("input:not([type=hidden]),textarea,select")].some(el=>{
  if(el.disabled||el.getClientRects().length===0)return false;
  if(el.type==="checkbox"||el.type==="radio")return el.checked!==el.defaultChecked;
  if(el.tagName==="SELECT"){const initial=[...el.options].filter(o=>o.defaultSelected);return el.multiple?[...el.options].some(o=>o.selected!==o.defaultSelected):el.selectedIndex!==(initial.length?initial[0].index:0);}
  return el.value!==el.defaultValue;
 });
}
/** Ciclo de vida da página: sem consultas em aba oculta ou navegador offline. */
export function installVisibleSync({root,getContext,eligible=()=>true,refresh,interval=30000,idleMs=8000,doc=document,win=window}){
 const warn=message=>{
  const host=root.querySelector(".page-content,#agenda-db-content,.app-main")||root;
  let note=root.querySelector("[data-visible-sync-note]");
  if(!message){note?.remove();return;}
  if(!note){note=doc.createElement("p");note.dataset.visibleSyncNote="";note.className="notice";note.setAttribute("role","status");host.prepend(note);}
  note.textContent=message;
 };
 const sync=createVisibleSync({getContext,eligible:()=>!doc.hidden&&win.navigator.onLine!==false&&eligible()&&!hasActiveEdit(root,doc),refresh,interval,idleMs,onError:()=>warn("Atualização indisponível. Os dados exibidos podem estar desatualizados."),onSuccess:()=>warn("")});
 const events=["pointerdown","keydown","input","change","submit","click","dragstart","drop","focusin"];
 for(const event of events)doc.addEventListener(event,sync.interact,true);
 const tick=()=>void sync.tick();
 const timer=win.setInterval(tick,5000);
 const resume=()=>{sync.invalidate();tick();};
 doc.addEventListener("visibilitychange",resume);win.addEventListener("online",resume);win.addEventListener("offline",sync.invalidate);
 return ()=>{sync.dispose();win.clearInterval(timer);for(const event of events)doc.removeEventListener(event,sync.interact,true);doc.removeEventListener("visibilitychange",resume);win.removeEventListener("online",resume);win.removeEventListener("offline",sync.invalidate);};
}
