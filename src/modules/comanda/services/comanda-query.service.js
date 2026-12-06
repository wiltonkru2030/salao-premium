/**
 * Consultas de detalhes da Comanda, sem estado global ou manipulação de interface.
 */
import {userErrorMessage} from "../../../utils/errors.js";
import {readFinancePages} from "../../finance/finance-pagination.js";
/**
 * Carrega itens, pagamentos e catálogos autorizados da organização.
 * @param {object} options Cliente, comanda, organização e permissões de leitura.
 * @returns {Promise<object>} Dados para composição dos detalhes.
 */
export async function queryComandaDetails({supabase,order,orgId,canPay,canManage}){
 if(!supabase?.from||!order?.id||!orgId)throw new TypeError("Contexto da comanda inválido.");
 const paged=async build=>({data:await readFinancePages(build),error:null});
 const catalog=(table,columns)=>{let q=supabase.from(table).select(columns).eq("org_id",orgId).eq("active",true);return order.branch_id?q.or("branch_id.eq."+order.branch_id+",branch_id.is.null"):q.is("branch_id",null);};
 const [items,payments,customer,professional,services,products,professionals]=await Promise.all([
  paged(()=>supabase.from("service_order_items").select("id,item_type,description,quantity,unit_price,discount,total,professional_id,created_at").eq("org_id",orgId).eq("order_id",order.id).order("created_at").order("id")),
  canPay?paged(()=>supabase.from("service_order_payments").select("id,amount,payment_method,status,paid_at,refunded_at,refund_cash_movement_id").eq("org_id",orgId).eq("order_id",order.id).order("paid_at").order("id")):Promise.resolve({data:[],error:null}),
  order.customer_id?supabase.from("customers").select("id,name,phone").eq("org_id",orgId).eq("id",order.customer_id).maybeSingle():Promise.resolve({data:null,error:null}),
  order.assigned_professional_id?supabase.from("professionals").select("id,name").eq("org_id",orgId).eq("id",order.assigned_professional_id).maybeSingle():Promise.resolve({data:null,error:null}),
  paged(()=>catalog("services","id,name,price,duration_minutes").order("name").order("id")),
  canManage||canPay?paged(()=>catalog("products","id,name,sale_price,stock_quantity").order("name").order("id")):Promise.resolve({data:[],error:null}),
  paged(()=>catalog("professionals","id,name").order("name").order("id"))
 ]);
 for(const [label,result] of [["itens",items],["pagamentos",payments],["cliente",customer],["profissional",professional],["serviços",services],["produtos",products],["equipe",professionals]]) {
  if(result.error) throw new Error("Falha ao carregar "+label+
": "+userErrorMessage(result.error));
 }
 return {items:items.data||[],payments:payments.data||[],customer:customer.data,professional:professional.data,services:services.data||[],products:products.data||[],professionals:professionals.data||[]};
}
