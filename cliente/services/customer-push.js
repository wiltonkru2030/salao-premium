/** Push exclusivo da cliente: configuração pública própria, consentimento e sessão independente. */
import {professionalFirebaseConfig} from "../../professional/firebase-public.config.js";
const SDK="https://www.gstatic.com/firebasejs/11.10.0/",KEY="salao-premium:customer-push-consent-v1";
export function readCustomerPushConfig(env=import.meta.env||{}){
 if(env.VITE_CUSTOMER_PUSH!=="true")return null;
 try{
  const raw=JSON.parse(env.VITE_CUSTOMER_FIREBASE_CONFIG||"null"),vapidKey=env.VITE_CUSTOMER_FIREBASE_VAPID_KEY;
  if(!raw||raw.projectId!==professionalFirebaseConfig.projectId||raw.messagingSenderId!==professionalFirebaseConfig.messagingSenderId||raw.appId===professionalFirebaseConfig.appId||!["apiKey","projectId","messagingSenderId","appId"].every(k=>typeof raw[k]==="string"&&raw[k])||typeof vapidKey!=="string"||!vapidKey)return null;
  return {config:Object.fromEntries(["apiKey","projectId","messagingSenderId","appId"].map(k=>[k,raw[k]])),vapidKey};
 }catch{return null;}
}
export const validNoticeId=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const titles=new Set(["Novo agendamento","Seu horário foi confirmado","Seu agendamento foi cancelado","Seu horário foi alterado","Atendimento concluído","Agendamento atualizado","Seu atendimento está próximo","Novo cupom disponível"]);
export function customerPushNotice(payload){
 const id=payload?.data?.notification_id;
 if(payload?.data?.kind!=="customer_update"||!validNoticeId(id))return null;
 return {title:titles.has(payload.data.title)?payload.data.title:"SALÃO PREMIUM",options:{body:"SALÃO PREMIUM · Abra o aplicativo para conferir os detalhes.",tag:"sp-customer-alert-"+id,icon:"/professional/notification-icon.webp",badge:"/professional/notification-badge.png",data:{notificationId:id}}};
}
export function createCustomerPush({client,config=readCustomerPushConfig(),onMessage=()=>{}}){
 let active=null,pending=false,revision=0,listener=null,instance=null;
 const read=()=>{try{return localStorage.getItem(KEY);}catch{return null;}};
 const save=id=>{try{if(id)localStorage.setItem(KEY,id);else localStorage.removeItem(KEY);}catch{/* não salva credenciais */}};
 async function messaging(){
  if(!instance){
   const [fb,sdk]=await Promise.all([import(/* @vite-ignore */SDK+"firebase-app.js"),import(/* @vite-ignore */SDK+"firebase-messaging.js")]);
   if(!await sdk.isSupported())throw new Error("Este navegador não oferece notificações.");
   const app=fb.getApps().find(x=>x.name==="salao-cliente-push")||fb.initializeApp(config.config,"salao-cliente-push");
   instance={sdk,messaging:sdk.getMessaging(app)};
  }return instance;
 }
 async function setDevice(token,enabled){
  const {data,error}=await client.rpc("set_customer_push_device",{device_token:token,enabled});
  if(error||data!==enabled)throw new Error("Não foi possível atualizar as notificações deste aparelho.");
 }
 async function subscribe(userId,current=()=>true,restore=false){
  if(!config||!globalThis.Notification||!globalThis.navigator?.serviceWorker)throw new Error("Notificações no aparelho indisponíveis.");
  if(pending)throw new Error("Aguarde a operação anterior.");
  pending=true;const epoch=++revision,valid=()=>epoch===revision&&current();
  try{
   if(restore&&(read()!==userId||Notification.permission!=="granted"))return false;
   if(!restore&&await Notification.requestPermission()!=="granted")throw new Error("Permissão de notificações não concedida.");
   if(!valid())return false;
   const url=new URL("/cliente/sw.js",location.origin);url.searchParams.set("fcm",JSON.stringify(config.config));
   const registration=await navigator.serviceWorker.register(url,{scope:"/cliente/",updateViaCache:"none"});
   const m=await messaging();
   if(read()&&read()!==userId){await m.sdk.deleteToken(m.messaging);save(null);}
   if(restore&&!await registration.pushManager.getSubscription())return false;
   const token=await m.sdk.getToken(m.messaging,{vapidKey:config.vapidKey,serviceWorkerRegistration:registration});
   if(!token||!valid())return false;
   await setDevice(token,true);if(!valid())return false;
   active={userId,token};save(userId);listener?.();
   listener=m.sdk.onMessage(m.messaging,payload=>{if(!valid())return;const notice=customerPushNotice(payload);if(!notice)return;onMessage();if(Notification.permission==="granted")void registration.showNotification(notice.title,notice.options).catch(()=>{});});
   return true;
  }finally{pending=false;}
 }
 async function disable(){
  revision++;listener?.();listener=null;const previous=active;active=null;save(null);
  let failed=false;
  if(previous)try{await setDevice(previous.token,false);}catch{failed=true;}
  try{if(config&&instance)await instance.sdk.deleteToken(instance.messaging);}catch{failed=true;}
  if(failed)throw new Error("Não foi possível confirmar a remoção. Revogue a permissão no navegador.");
  return false;
 }
 function detach(){revision++;listener?.();listener=null;active=null;}
 return {configured:!!config,enabled:()=>!!active,enable:(id,current)=>subscribe(id,current),restore:(id,current)=>config&&read()===id?subscribe(id,current,true):Promise.resolve(false),disable,detach};
}
