/** Calendário mensal com datas civis; evita mudança do dia causada por conversão UTC. */
export function bookingToday(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");}
export function shiftBookingMonth(month,delta){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!Number.isInteger(delta))throw new Error("Mês inválido.");
 const [y,m]=month.split("-").map(Number);return new Date(Date.UTC(y,m-1+delta,1)).toISOString().slice(0,7);
}
export function bookingMonthDays(month,today=bookingToday()){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new Error("Mês inválido.");
 const [y,m]=month.split("-").map(Number),first=new Date(Date.UTC(y,m-1,1)),count=new Date(Date.UTC(y,m,0)).getUTCDate();
 return {label:new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"}).format(first),leading:first.getUTCDay(),days:Array.from({length:count},(_,i)=>{const date=month+"-"+String(i+1).padStart(2,"0");return {date,day:i+1,past:date<today};})};
}
