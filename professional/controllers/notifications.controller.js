/** createNotificationsController — coordena estado e serviços; não possui sessão global. */
import {fetchProfessionalNotifications,markProfessionalNotificationsRead} from "../notifications.service.js";

/** Recebe dependências e retorna operações do módulo. Respostas antigas são descartadas por geração de sessão. */
export function createNotificationsController({state,supabase,getEpoch,render,showNotice,notificationsEnabled,updateUnread=()=>{},onNewNotices=()=>{}}) {
 let knownEpoch=null,knownIds=new Set();
 /** Consulta a central e o contador; respostas de sessões anteriores são ignoradas. */
 async function loadNotifications({silent=false}={}){
  if(!notificationsEnabled||state.role!=="professional"||state.notificationsStatus==="loading")return;
  const epoch=getEpoch(),onlyUnread=state.notificationsFilter;
  const previousStatus=state.notificationsStatus,previousItems=JSON.stringify(state.notifications),previousUnread=state.notificationsUnread;
  state.notificationsStatus="loading";
  if(state.page==="Notificações"&&!silent)render();
  try{
   const result=await fetchProfessionalNotifications({client:supabase,organizationId:state.orgId,onlyUnread});
   if(epoch!==getEpoch())return;
   const newItems=knownEpoch===epoch?result.items.filter(item=>!item.read_at&&!knownIds.has(item.id)):[];
   if(knownEpoch!==epoch){knownEpoch=epoch;knownIds=new Set();}
   for(const item of result.items)knownIds.add(item.id);
   state.notifications=result.items;state.notificationsUnread=result.unreadCount;state.notificationsStatus="ready";updateUnread(result.unreadCount);
   if(newItems.length)onNewNotices(newItems);
  }catch{
   if(epoch!==getEpoch())return;
   // Uma falha de sincronização em segundo plano não apaga avisos já consultados.
   if(silent&&previousStatus==="ready"){state.notificationsStatus="ready";return;}
   state.notifications=[];state.notificationsStatus="error";
  }
  if(epoch===getEpoch()&&state.page==="Notificações"&&(!silent||previousStatus!==state.notificationsStatus||previousUnread!==state.notificationsUnread||previousItems!==JSON.stringify(state.notifications)))render();
 }
 /** Marca somente notificações da conta ativa; recarrega o extrato após confirmação. */
 async function readNotifications(control,id=null){
  if(!notificationsEnabled||state.role!=="professional"||state.page!=="Notificações"||state.notificationsStatus!=="ready"||control.disabled)return;
  if(id&&!state.notifications.some(item=>item.id===id))return;
  const epoch=getEpoch();
  control.disabled=true;
  try{
   await markProfessionalNotificationsRead({client:supabase,organizationId:state.orgId,notificationId:id});
   if(epoch!==getEpoch())return;
   await loadNotifications();
  }catch(error){if(epoch===getEpoch()&&state.page==="Notificações")showNotice(error.message);}
  finally{if(control.isConnected)control.disabled=false;}
 }
 return {loadNotifications,readNotifications};
}
