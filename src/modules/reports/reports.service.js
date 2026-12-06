/** Consultas mensais dos relatórios, sem dependência da interface. */
import {readFinancePages} from "../finance/finance-pagination.js";
/** Consulta fontes financeiras e operacionais da organização no intervalo informado. */
export async function queryReports({supabase,orgId,branchId=null,startIso,endIso}){
 if(!supabase?.from||!orgId||!startIso||!endIso||startIso>=endIso)throw new Error("Período ou organização inválidos.");
    // Cada fonte utiliza uma data de referência própria; nenhuma lista tem limite silencioso.
    const query=(table,fields,dateField,configure=q=>q)=>()=>{
      let q=supabase.from(table).select(fields).eq("org_id",orgId).gte(dateField,startIso).lt(dateField,endIso);
      if(branchId&&table!=="commissions")q=q.eq("branch_id",branchId);
      return configure(q).order(dateField,{ascending:false}).order("id",{ascending:false});
    };
    const [payments,refunds,movements,closedOrders,orders,appointments,commissions,paidCommissions]=await Promise.all([
      readFinancePages(query("service_order_payments","id,amount,status,paid_at","paid_at")),
      readFinancePages(query("service_order_payments","id,amount,status,refunded_at","refunded_at",q=>q.eq("status","refunded"))),
      readFinancePages(query("cash_movements","id,movement_type,category,amount,created_at","created_at")),
      readFinancePages(query("service_orders","id,status,total,closed_at","closed_at",q=>q.eq("status","closed"))),
      readFinancePages(query("service_orders","id,status,created_at","created_at")),
      readFinancePages(query("appointments","id,status,starts_at","starts_at")),
      readFinancePages(query("commissions","id,amount,status,created_at,service_order_payment_id","created_at")),
      readFinancePages(query("commissions","id,amount,paid_at,service_order_payment_id","paid_at",q=>q.eq("status","paid")))
    ]);

 // A origem histórica da comissão vem da parcela, não da filial atual do profissional.
 if(branchId){
   const ids=[...new Set([...commissions,...paidCommissions].map(c=>c.service_order_payment_id).filter(Boolean))];
   const matched=new Set();
   for(let i=0;i<ids.length;i+=100){
     const batch=ids.slice(i,i+100);
     const rows=await readFinancePages(()=>supabase.from("service_order_payments").select("id").eq("org_id",orgId).eq("branch_id",branchId).in("id",batch).order("id"));
     rows.forEach(row=>matched.add(row.id));
   }
   return {payments,refunds,movements,closedOrders,orders,appointments,commissions:commissions.filter(c=>matched.has(c.service_order_payment_id)),paidCommissions:paidCommissions.filter(c=>matched.has(c.service_order_payment_id))};
 }
 return {payments,refunds,movements,closedOrders,orders,appointments,commissions,paidCommissions};
}
