/** Estoque administrativo: valida entradas e usa RPC transacional existente. */
export function stockStatus(product){
 const qty=Number(product.stock_quantity),min=Number(product.min_stock);
 return qty<=0?"empty":qty<=min?"low":"ok";
}
/** Calcula prévia; o saldo definitivo é bloqueado e conferido pelo banco. */
export function prepareStockMovement({product,type,quantity,reason}){
 const qty=Number(quantity),balance=Number(product?.stock_quantity),memo=String(reason??"").trim();
 if(!product?.id||!product.active||!["in","out","adjustment"].includes(type))throw new Error("Selecione um produto ativo e uma movimentação válida.");
 if(String(quantity??"").trim()===""||!Number.isFinite(qty)||qty<0||Number(qty.toFixed(3))!==qty||(type!=="adjustment"&&qty===0))throw new Error("Informe uma quantidade válida, com até três casas decimais.");
 if(!Number.isFinite(balance)||balance<0)throw new Error("Atualize o saldo do produto.");
 if(memo.length<3||memo.length>240)throw new Error("Informe um motivo entre 3 e 240 caracteres.");
 const next=type==="adjustment"?qty:Math.round((balance+(type==="in"?qty:-qty))*1000)/1000;
 if(next<0)throw new Error("A saída supera o estoque disponível.");
 if(next===balance)throw new Error("A movimentação não altera o saldo.");
 return {next,args:{p_product_id:product.id,p_movement_type:type,p_quantity:qty,p_reason:memo,p_unit_cost:null}};
}
export async function adjustStock({client,product,type,quantity,reason}){
 const {args}=prepareStockMovement({product,type,quantity,reason});
 const {data,error}=await client.rpc("adjust_product_stock",args);
 if(error)throw error;
 if(data?.product_id!==product.id||data.stock_quantity==null||!Number.isFinite(Number(data.stock_quantity))||Number(data.stock_quantity)<0)throw new Error("Movimentação sem confirmação. Confira o histórico antes de repetir.");
 return Number(data.stock_quantity);
}
export async function readStockHistory({client,orgId,productId}){
 if(!orgId||!productId)throw new Error("Produto não identificado.");
 const {data,error}=await client.from("inventory_movements").select("id,movement_type,quantity,reason,created_at").eq("org_id",orgId).eq("product_id",productId).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(50);
 if(error)throw error;
 return data||[];
}
