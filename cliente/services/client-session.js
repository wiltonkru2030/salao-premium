/** Coordena a autenticação fora do lock Auth, preservando sessão válida em falha transitória. */
import {isInvalidCustomerSession} from "../auth-utils.js";
/** A interface só libera módulos após verificar identidade no servidor. Retry não usa dados privados antigos. */
export function startClientSession({subscribeToAuthChanges,getCurrentUser,signOut,getUserId,setSession,setVerified=()=>{},resetAccountState,getEpoch,isCurrent,requireCurrent,renderLogin,renderLoading,renderRetry=renderLogin,loadProfile,loadPublicSalons,loadFavorites,renderApp,afterReady=async()=>{}}){
 renderLoading();
 let initialEventSeen=false,lastSession=null,checking=false,needsRetry=false;
 async function verify(epoch,id){
  if(!isCurrent(epoch))return;
  checking=true;needsRetry=false;
  try{
   const user=await getCurrentUser();requireCurrent(epoch);
   if(user?.id!==id)throw Object.assign(new Error("Sessão inválida."),{code:"CUSTOMER_SESSION_MISMATCH"});
   await loadProfile();requireCurrent(epoch);
   await Promise.all([loadPublicSalons(),loadFavorites()]);requireCurrent(epoch);
   setVerified(true);renderApp();await afterReady();
  }catch(error){
   if(!isCurrent(epoch))return;
   setVerified(false);
   if(isInvalidCustomerSession(error)){
    setSession(null);resetAccountState(null);lastSession=null;
    renderLogin("Sua sessão terminou. Entre novamente.");
    try{await signOut();}catch{/* próxima tentativa verifica a sessão */}
   }else{
    needsRetry=true;
    renderRetry("Não foi possível verificar sua conta. Confira a conexão e tente novamente.");
   }
  }finally{if(isCurrent(epoch))checking=false;}
 }
 subscribeToAuthChanges(session=>{
  const id=session?.user?.id||null;
  lastSession=session;
  if(id===getUserId()){
   setSession(session);
   if(!initialEventSeen&&!id)renderLogin();
   initialEventSeen=true;
   return;
  }
  initialEventSeen=true;checking=false;needsRetry=false;
  resetAccountState(id);setSession(session);
  if(!id){renderLogin();return;}
  const epoch=getEpoch();renderLoading();
  setTimeout(()=>void verify(epoch,id),0);
 });
 /** Reinicia a consulta da mesma identidade; troca de conta invalida a geração anterior. */
 async function retry(){
  const id=lastSession?.user?.id;
  if(!id||checking||!needsRetry)return;
  resetAccountState(id);setSession(lastSession);
  renderLoading();await verify(getEpoch(),id);
 }
 return {retry};
}
