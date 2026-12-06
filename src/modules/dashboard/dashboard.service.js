/** Indicadores do Dashboard: consultas limitadas ao tenant e à unidade selecionada.
 * Não altera dados e não substitui RLS. O caixa é a fonte dos recebimentos líquidos.
 */
import {readFinancePages,sumFinanceAmounts} from "../finance/finance-pagination.js";

const FINANCE_ROLES=new Set(["owner","admin","manager","finance"]);
const FUTURE_STATUSES=["scheduled","confirmed"];
export function canViewDashboardFinance(role){return FINANCE_ROLES.has(role);}

/** Períodos no fuso local do navegador, igual ao Financeiro existente. */
export function dashboardPeriods(now=new Date()){
 const dayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const dayEnd=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
 const monthStart=new Date(now.getFullYear(),now.getMonth(),1);
 const nextMonth=new Date(now.getFullYear(),now.getMonth()+1,1);
 const days=Array.from({length:7},(_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-6+i));
 return {dayStart,dayEnd,monthStart,nextMonth,days,queryStart:days[0]<monthStart?days[0]:monthStart};
}
function inPeriod(row,start,end){const at=Date.parse(row.created_at);return at>=+start&&at<+end;}
/** Recebimentos de comandas menos estornos na data do movimento, excluindo suprimentos e despesas. */
export function netOrderReceipts(rows,start,end){
 const scoped=rows.filter(row=>inPeriod(row,start,end));
 const receipts=sumFinanceAmounts(scoped,r=>r.movement_type==="income"&&r.category==="service_order");
 const refunds=sumFinanceAmounts(scoped,r=>r.movement_type==="expense"&&r.category==="service_order_refund");
 return (Math.round(receipts*100)-Math.round(refunds*100))/100;
}
export function summarizeDashboardMoney(rows,periods,commissions){
 return {
  today:netOrderReceipts(rows,periods.dayStart,periods.dayEnd),
  month:netOrderReceipts(rows,periods.monthStart,periods.nextMonth),
  week:periods.days.map(day=>({day,amount:netOrderReceipts(rows,day,new Date(day.getFullYear(),day.getMonth(),day.getDate()+1))})),
  pending:commissions===null?null:sumFinanceAmounts(commissions,r=>["pending","approved"].includes(r.status))
 };
}
async function count(query){
 const {count,error}=await query;
 if(error)throw error;
 if(!Number.isSafeInteger(count)||count<0)throw new Error("Não foi possível conferir a contagem do painel.");
 return count;
}
export async function fetchDashboard({client,orgId,branchId=null,allUnits=false,role,now=new Date()}){
 if(!client?.from||!orgId||(!branchId&&!allUnits))throw new Error("Selecione uma unidade para consultar o painel.");
 const periods=dashboardPeriods(now);
 const scoped=(table,columns,opts,shared=false)=>{
  let query=client.from(table).select(columns,opts).eq("org_id",orgId);
  if(branchId)query=shared?query.or("branch_id.eq."+branchId+",branch_id.is.null"):query.eq("branch_id",branchId);
  return query;
 };
 const countOpts={count:"exact",head:true};
 const future=opts=>scoped("appointments",opts?"id":"id,customer_name,service_name,professional_name,starts_at,status",opts)
  .gte("starts_at",now.toISOString()).in("status",FUTURE_STATUSES);
 const today=()=>scoped("appointments","id",countOpts).gte("starts_at",periods.dayStart.toISOString()).lt("starts_at",periods.dayEnd.toISOString());
 const [preview,upcoming,scheduled,completed,customers,professionals,services]=await Promise.all([
  future().order("starts_at").order("id").limit(6),
  count(future(countOpts)),
  count(today().not("status","in","(cancelled,no_show)")),
  count(today().eq("status","completed")),
  ...["customers","professionals","services"].map(table=>count(scoped(table,"id",countOpts,true).eq("active",true)))
 ]);
 if(preview.error)throw preview.error;
 let finance=null,financeError=null;
 if(canViewDashboardFinance(role)){
  try {
   const movements=await readFinancePages(()=>scoped("cash_movements","id,movement_type,category,amount,created_at")
    .gte("created_at",periods.queryStart.toISOString()).lt("created_at",periods.nextMonth.toISOString())
    .in("category",["service_order","service_order_refund"]).order("created_at").order("id"));
   // A filial histórica vem do recebimento, nunca do cadastro atual do profissional.
   // Lançamentos legados sem recebimento não podem ser atribuídos à unidade com segurança.
   let commissions=await readFinancePages(()=>client.from("commissions").select("id,amount,status,service_order_payment_id")
    .eq("org_id",orgId).in("status",["pending","approved"]).order("id"));
   if(branchId){
    const ids=[...new Set(commissions.map(row=>row.service_order_payment_id).filter(Boolean))];
    const matched=new Set();
    for(let i=0;i<ids.length;i+=100){
     const payments=await readFinancePages(()=>scoped("service_order_payments","id").in("id",ids.slice(i,i+100)).order("id"));
     for(const payment of payments)matched.add(payment.id);
    }
    commissions=commissions.filter(row=>matched.has(row.service_order_payment_id));
   }
   finance=summarizeDashboardMoney(movements,periods,commissions);
  }catch(error){financeError=error;}
 }
 return {appointments:preview.data||[],upcoming,scheduled,completed,customers,professionals,services,finance,financeError,periods};
}
