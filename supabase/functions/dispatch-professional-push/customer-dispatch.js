/** Transporte da cliente: fila, revalidação e confirmação independentes do profissional. */
export async function dispatchCustomerPush({admin,projectId,bearer,fetchImpl=fetch}){
 const {data:jobs,error}=await admin.rpc("claim_customer_push_deliveries");
 if(error||!Array.isArray(jobs))return {sent:0,retry:0,invalid:0,unconfirmed:1};
 const stats={sent:0,retry:0,invalid:0,unconfirmed:0};
 const titles=new Set(["Novo agendamento","Seu horário foi confirmado","Seu agendamento foi cancelado","Seu horário foi alterado","Atendimento concluído","Agendamento atualizado","Seu atendimento está próximo","Novo cupom disponível"]);
 for(let i=0;i<jobs.length;i+=6)await Promise.all(jobs.slice(i,i+6).map(async job=>{
  const args={target_notification:job.notification_id,target_device:job.device_id,target_lease:job.lease_id};
  let outcome="retry";
  try{
   const result=await admin.rpc("get_customer_push_title",args);
   if(result.error||!titles.has(result.data))throw Error("Aviso indisponível");
   const response=await fetchImpl("https://fcm.googleapis.com/v1/projects/"+projectId+"/messages:send",{
    method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json"},
    body:JSON.stringify({message:{token:job.token,data:{kind:"customer_update",notification_id:job.notification_id,title:result.data},webpush:{headers:{TTL:"300",Urgency:"normal"}},android:{priority:"HIGH",ttl:"300s",notification:{title:"SALÃO PREMIUM",body:"Você tem uma nova atualização. Abra o aplicativo para conferir.",visibility:"PRIVATE",tag:"sp-customer-"+job.notification_id}},apns:{headers:{"apns-priority":"10","apns-push-type":"alert"},payload:{aps:{alert:{title:"SALÃO PREMIUM",body:"Você tem uma nova atualização. Abra o aplicativo para conferir."},sound:"default"}}}}}),signal:AbortSignal.timeout(8000)
   });
   if(response.ok)outcome="sent";
   else if((await response.json().catch(()=>null))?.error?.details?.some(d=>d.errorCode==="UNREGISTERED"))outcome="invalid";
  }catch{/* mantém retry; nunca registra token ou conteúdo da mensagem */}
  try{
   const finished=await admin.rpc("finish_customer_push_delivery",{...args,outcome});
   if(finished.error||finished.data!==true)stats.unconfirmed++;else stats[outcome]++;
  }catch{stats.unconfirmed++;}
 }));
 return stats;
}
