/** Worker independente da cliente. Não cacheia nem expõe dados privados. */
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
const valid=id=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const titles=new Set(["Novo agendamento","Seu horário foi confirmado","Seu agendamento foi cancelado","Seu horário foi alterado","Atendimento concluído","Agendamento atualizado","Seu atendimento está próximo","Novo cupom disponível"]);
self.addEventListener("notificationclick",e=>{
 if(!String(e.notification.tag||"").startsWith("sp-customer-alert-"))return;
 e.notification.close();e.waitUntil((async()=>{
  const url=new URL("./",self.registration.scope),id=e.notification.data?.notificationId;
  if(valid(id))url.searchParams.set("notification",id);
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const existing=windows.find(c=>c.url.startsWith(self.registration.scope));
  if(existing){try{const updated=await existing.navigate(url.href);if(updated){await updated.focus();return;}}catch{}}
  await self.clients.openWindow(url.href);
 })());
});
try{
 const config=JSON.parse(new URL(self.location.href).searchParams.get("fcm")||"null");
 if(config?.appId&&config?.projectId&&config?.apiKey&&config?.messagingSenderId){
  importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js","https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");
  firebase.initializeApp(config);firebase.messaging().onBackgroundMessage(payload=>{
   const id=payload.data?.notification_id;
   if(payload.data?.kind!=="customer_update"||!valid(id))return;
   return self.registration.showNotification(titles.has(payload.data.title)?payload.data.title:"SALÃO PREMIUM",{body:"SALÃO PREMIUM · Abra o aplicativo para conferir os detalhes.",tag:"sp-customer-alert-"+id,icon:"/professional/notification-icon.webp",badge:"/professional/notification-badge.png",data:{notificationId:id}});
  });
 }
}catch{/* central interna independente */}
