/** Filtros puros: usa o fuso do estabelecimento, mantém agrupamentos autorizados. */
export const STATUS_LABELS={pending:"Pendente",scheduled:"Agendado",confirmed:"Confirmado",arrived:"Cliente chegou",in_progress:"Em atendimento",completed:"Concluído",cancelled:"Cancelado",no_show:"Não compareceu"};
const terminal=new Set(["completed","cancelled","no_show"]);
export const emptyAppointmentFilters=()=>({tab:"upcoming",salon:"",date:"",status:""});
export function appointmentDay(row){
 const date=new Date(row.starts_at);if(!Number.isFinite(date.getTime()))return "";
 try{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:row.timezone||undefined,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);return ["year","month","day"].map(key=>parts.find(p=>p.type===key)?.value).join("-");}catch{return date.toISOString().slice(0,10);}
}
export function salonKey(row){return row.org_id||row.salon_name||"";}
export function isUpcoming(row,now=Date.now()){return !terminal.has(row.status)&&(Date.parse(row.ends_at||row.starts_at)>now||["arrived","in_progress"].includes(row.status));}
export function filterAppointments(rows,filters={},now=Date.now()){
 const tab=filters.tab||"all";
 return rows.filter(row=>(tab==="all"||(tab==="upcoming"?isUpcoming(row,now):!isUpcoming(row,now)))&&(!filters.salon||salonKey(row)===filters.salon)&&(!filters.date||appointmentDay(row)===filters.date)&&(!filters.status||row.status===filters.status)).sort((a,b)=>(tab==="upcoming"?1:-1)*(Date.parse(a.starts_at)-Date.parse(b.starts_at)));
}
export function groupVisibleAppointments(rows){
 const map=new Map();
 for(const row of rows){const key=row.appointment_group_id&&row.org_id?"group:"+row.org_id+":"+row.appointment_group_id:"single:"+row.appointment_id;const bucket=map.get(key)||[];bucket.push(row);map.set(key,bucket);}
 return [...map.values()];
}
