/** Ponte FCM nativa: usa plugin injetado e o mesmo contrato de dispositivos da cliente.
 * Não registra tokens de usuários diferentes, nem confia em dados privados da notificação.
 * A integração com Firebase/APNs deve ser configurada no projeto nativo.
 */
import {validNoticeId} from "./customer-push.js";
export function createNativeCustomerPush({client,messaging,onMessage=()=>{},onOpen=()=>{},configured=false}={}){
 let current=null,generation=0,pending=false,handles=[];
 const available=!!(configured&&messaging?.getToken&&messaging?.requestPermissions&&messaging?.addListener&&messaging?.deleteToken&&client?.rpc);
 async function setDevice(token,enabled){
  const result=await client.rpc("set_customer_push_device",{device_token:token,enabled});
  if(result.error||result.data!==enabled)throw new Error("Não foi possível atualizar as notificações.");
 }
 function validPayload(payload){const data=payload?.notification?.data??payload?.data;return data?.kind==="customer_update"&&validNoticeId(data.notification_id)?data.notification_id:null;}
 function detach(){generation++;current=null;const old=handles;handles=[];for(const h of old)void h.remove().catch(()=>{});}
 async function enable(userId,isCurrent=()=>true,restore=false){
  if(!available)throw new Error("Notificações nativas indisponíveis.");
  if(pending)throw new Error("Aguarde a operação anterior.");
  pending=true;const epoch=++generation,valid=()=>epoch===generation&&isCurrent();
  try{
   const permission=restore?await messaging.checkPermissions():await messaging.requestPermissions();
   if(permission.receive!=="granted"||!valid())return false;
   const {token}=await messaging.getToken();if(typeof token!=="string"||!token||!valid())return false;
   await setDevice(token,true);
   if(!valid())return false;
   current={userId,token};
   for(const event of ["notificationReceived","notificationActionPerformed"]){
    const handle=await messaging.addListener(event,payload=>{if(!valid())return;const id=validPayload(payload);if(id)(event==="notificationReceived"?onMessage:onOpen)(id);});
    if(valid())handles.push(handle);else await handle.remove();
   }
   return valid();
  }finally{pending=false;}
 }
 async function disable(){
  const previous=current;detach();if(!previous)return false;
  await setDevice(previous.token,false);await messaging.deleteToken();return false;
 }
 return {configured:available,enabled:()=>!!current,enable:(userId,isCurrent)=>enable(userId,isCurrent),restore:async()=>false,disable,detach};
}
