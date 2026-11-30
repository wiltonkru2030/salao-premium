/** Seleção local do grupo: não reserva horários; o banco valida todos novamente na confirmação. */
export function addGroupSelection(items,{service,slot,date,couponCode=null,couponPreview=null}){
 if(!Array.isArray(items)||items.length>=5)throw new Error("Selecione até cinco serviços.");
 if(!service?.service_id||!slot?.professional_id||!date)throw new Error("Selecione serviço, profissional e horário.");
 if(items.some(i=>i.service_id===service.service_id))throw new Error("Este serviço já está na seleção. Remova-o para escolher outro horário.");
 if(items.some(i=>i.date!==date))throw new Error("Escolha serviços no mesmo dia.");
 const start=Date.parse(slot.starts_at),duration=Number(service.duration_minutes),price=Number(couponCode?couponPreview?.finalAmount:service.price);
 if(!Number.isFinite(start)||start<=Date.now()||!Number.isSafeInteger(duration)||duration<1||!Number.isFinite(price)||price<0||(!couponCode&&service.price==null))throw new Error("Confira os dados do serviço.");
 const end=start+duration*60000;
 if(items.some(i=>Date.parse(i.starts_at)<end&&Date.parse(i.starts_at)+i.expected_duration*60000>start))throw new Error("Os serviços não podem ocupar o mesmo horário.");
 return [...items,{service_id:service.service_id,professional_id:slot.professional_id,starts_at:new Date(start).toISOString(),expected_duration:duration,expected_price:Math.round(price*100)/100,coupon_code:couponCode,date,serviceName:service.service_name,professionalName:slot.professional_name}].sort((x,y)=>Date.parse(x.starts_at)-Date.parse(y.starts_at));
}
export function summarizeGroup(items=[]){return {count:items.length,minutes:items.reduce((s,i)=>s+i.expected_duration,0),total:items.reduce((s,i)=>s+Math.round(i.expected_price*100),0)/100};}
export function groupBookingPayload(items){
 if(!Array.isArray(items)||items.length<2||items.length>5)throw new Error("Escolha de dois a cinco serviços.");
 return items.map(({service_id,professional_id,starts_at,expected_duration,expected_price,coupon_code})=>({service_id,professional_id,starts_at,expected_duration,expected_price,coupon_code}));
}
