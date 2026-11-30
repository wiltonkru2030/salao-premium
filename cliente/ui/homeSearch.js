/** Debounce da pesquisa. Invalida imediatamente consultas anteriores e cancela timers na troca de conta. */
export function createHomeSearch({onInput,onSearch,delay=300,schedule=setTimeout,cancelTimer=clearTimeout}){
 let timer=null,version=0;
 function cancel(){version++;if(timer!==null)cancelTimer(timer);timer=null;}
 function input(value){cancel();const query=String(value||"").trim().slice(0,120),current=version;onInput(query);timer=schedule(()=>{timer=null;if(current===version)onSearch(query);},delay);}
 return {input,cancel};
}
