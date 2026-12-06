/**
 * Serviço de consulta de vendas do SALÃO PREMIUM.
 * Responsabilidade: carregar vendas, clientes e itens para a visão de histórico.
 * Segurança: todas as consultas são limitadas ao org_id; não realiza mutações financeiras.
 */
import {readFinancePages} from "../finance/finance-pagination.js";
function requireContext(client,orgId) {
  if(!client?.from)throw new TypeError("A conexão com o histórico de vendas não está disponível.");
  if(typeof orgId!=="string"||!orgId.trim())throw new TypeError("A organização ativa não foi identificada.");
}

/** Traduz erros de consulta em mensagens seguras em pt-BR. */
function mapSalesError(error) {
  if(error?.code==="42501")return new Error("Seu perfil não tem permissão para consultar o histórico de vendas.");
  if(["PGRST205","42P01"].includes(error?.code))return new Error("O histórico de vendas ainda não está disponível no banco.");
  return new Error("Não foi possível carregar o histórico de vendas.");
}

/**
 * Carrega as vendas recentes e os registros relacionados em lote.
 * @param {object} options Cliente Supabase, organização e limite opcional.
 * @returns {Promise<object>} Vendas, nomes de clientes e itens agrupados por venda.
 */
export async function fetchSalesWorkspace({client,orgId,branchId=null,limit=200,startIso=null,endIso=null}={}) {
  requireContext(client,orgId);
  if(!Number.isInteger(limit)||limit<1||limit>500)throw new TypeError("O limite de consulta deve ficar entre 1 e 500.");
  try {
    const period=Boolean(startIso||endIso);
    if(period&&(!startIso||!endIso||!Number.isFinite(Date.parse(startIso))||!Number.isFinite(Date.parse(endIso))||Date.parse(startIso)>=Date.parse(endIso)))throw new TypeError("Período inválido.");
    const salesQuery=()=>{
      let query=client.from("sales").select("id,sale_number,status,subtotal,discount,total,payment_method,notes,sold_at,customer_id,branch_id").eq("org_id",orgId);
      if(branchId)query=query.eq("branch_id",branchId);
      if(period)query=query.gte("sold_at",startIso).lt("sold_at",endIso);
      return query.order("sold_at",{ascending:false}).order("id",{ascending:false});
    };
    let rows;
    if(period)rows=await readFinancePages(salesQuery);
    else{const {data,error}=await salesQuery().limit(limit);if(error)throw error;rows=data||[];}
    const customerIds=[...new Set(rows.map(row=>row.customer_id).filter(Boolean))];
    const saleIds=rows.map(row=>row.id);
    const related=async(table,columns,key,ids)=>{
      const all=[];
      for(let i=0;i<ids.length;i+=100){
        const batch=ids.slice(i,i+100);
        all.push(...await readFinancePages(()=>client.from(table).select(columns).eq("org_id",orgId).in(key,batch).order("id")));
      }
      return all;
    };
    const [customerRows,itemRows]=await Promise.all([
      related("customers","id,name","id",customerIds),
      related("sale_items","id,sale_id,description,quantity,unit_price,discount,total","sale_id",saleIds)
    ]);
    const customers=new Map(customerRows.map(customer=>[customer.id,customer.name]));
    const itemsBySale=new Map();
    for(const item of itemRows) {
      const list=itemsBySale.get(item.sale_id)||[];
      list.push(item);
      itemsBySale.set(item.sale_id,list);
    }
    return {sales:rows,customers,itemsBySale};
  } catch(error) { throw mapSalesError(error); }
}
