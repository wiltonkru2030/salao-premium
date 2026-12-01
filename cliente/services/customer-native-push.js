/** Push nativo da cliente, com consentimento por conta e proteção de sessão.
 * O plugin Firebase Messaging só é usado quando instalado e configurado no pacote.
 * O backend valida a titularidade de cada notificação antes de exibir detalhes.
 */
import {validNoticeId} from "./customer-push.js";
const CONSENT="customer-native-push-consent-v1";
export function createNativeCustomerPush({client,messaging,storage,onMessage=()=>{},onOpen=()=>{},configured=false}={}){
 let active=null,revision=0,pending=false,handles=[];
 const available=!!(configured&&messaging?.getToken&&messaging?.requestPermissions&&messaging?.checkPermissions&&messaging?.addListener&&messaging?.deleteToken&&storage?.getItem&&storage?.setItem&&storage?.removeItem&&client?.rpc);
 async function setDevice(token,enabled){
  const {data,error}=await client.rpc("set_customer_push_device",{device_token:token,enabled});
  if(error||data!==enabled)throw new Error("Não foi possível atualizar as notificações.");
 }
 async function clearListeners(){const old=handles;handles=[];await Promise.allSettled(old.map(h=>h.remove()));}
 function detach(){revision++;active=null;void clearListeners();}
 function notice(payload){const data=payload?.notification?.data??payload?.data;return data?.kind==="customer_update"&&validNoticeId(data.notification_id)?data.notification_id:null;}
 async function subscribe(userId,isCurrent=()=>true,restore=false){
  if(!available){if(restore)return false;throw new Error("Notificações nativas indisponíveis.");}
  if(pending)throw new Error("Aguarde a operação anterior.");
  if(active?.userId===userId)return true;
  pending=true;const epoch=++revision,valid=()=>epoch===revision&&isCurrent();
  try{
   await clearListeners();
   const prior=await storage.getItem(CONSENT);
   if(!valid())return false;
   if(restore&&prior!==userId)return false;
   const permission=restore?await messaging.checkPermissions():await messaging.requestPermissions();
   if(permission.receive!=="granted"){if(restore)return false;throw new Error("Permissão de notificações não concedida.");}
   if(!valid())return false;
   if(prior&&prior!==userId){await messaging.deleteToken();await storage.removeItem(CONSENT);}
   if(!valid())return false;
   // Registra listeners antes de obter token para receber toque que abriu o app.
   let buffered=null;
   for(const event of ["notificationReceived","notificationActionPerformed","tokenReceived"]){
    const handle=await messaging.addListener(event,payload=>{
     if(!valid())return;
     if(event==="tokenReceived"){
      const token=payload?.token;if(typeof token!=="string"||!token||!active||token===active.token)return;
      void (async()=>{await setDevice(token,true);if(!valid()||active?.userId!==userId)return;active={userId,token};})().catch(()=>{});
      return;
     }
     const id=notice(payload);if(!id)return;
     if(event==="notificationReceived"){if(active?.userId===userId)onMessage(id);}
     else if(active?.userId===userId)onOpen(id);else buffered=id;
    });
    if(valid())handles.push(handle);else await handle.remove();
   }
   const {token}=await messaging.getToken();
   if(typeof token!=="string"||!token||!valid())return false;
   await setDevice(token,true);
   if(!valid()){await messaging.deleteToken().catch(()=>{});return false;}
   await storage.setItem(CONSENT,userId);
   if(!valid()){await messaging.deleteToken().catch(()=>{});return false;}
   active={userId,token};
   if(buffered)onOpen(buffered);
   return true;
  }finally{pending=false;if(!active)await clearListeners();}
 }
 async function disable(){
  if(!available)return false;
  revision++;const previous=active;active=null;await clearListeners();
  let failed=false;
  try{
   const consent=await storage.getItem(CONSENT);
   if(previous)await setDevice(previous.token,false);
   else if(consent){const {token}=await messaging.getToken();if(token)await setDevice(token,false);}
  }catch{failed=true;}
  try{await storage.removeItem(CONSENT);}catch{failed=true;}
  try{await messaging.deleteToken();}catch{failed=true;}
  if(failed)throw new Error("Não foi possível remover completamente as notificações. Revogue a permissão no aparelho.");
  return false;
 }
 return {configured:available,enabled:()=>!!active,enable:(id,current)=>subscribe(id,current),restore:(id,current)=>subscribe(id,current,true),disable,detach};
}
