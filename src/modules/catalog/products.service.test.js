/**
 * Testes do serviço de catálogo e estoque de produtos.
 * Responsabilidade: validar paginação, valores, escopo por organização e inativação.
 */
import assert from "node:assert/strict";
import {listProducts,saveProduct,setProductActive} from "./products.service.js";

function mockClient(tables={},error=null){
  const calls=[];
  const client={calls,from(table){
    const call={table,filters:[],action:null,payload:null,range:null};calls.push(call);
    const query={
      select(columns){call.columns=columns;return query;},
      insert(payload){call.action="insert";call.payload=payload;return query;},
      update(payload){call.action="update";call.payload=payload;return query;},
      eq(key,value){call.filters.push([key,value]);return query;},
      or(expression){call.or=expression;return query;},
      order(key){call.order=key;return query;},
      range(start,end){call.range=[start,end];return query;},
      single(){return Promise.resolve({data:error?null:{id:"new"},error});},
      maybeSingle(){const row=(tables[table]||[]).find(row=>call.filters.every(([key,value])=>row[key]===value));return Promise.resolve({data:error?null:row||null,error});},
      then(resolve,reject){
        if(error)return Promise.resolve({data:null,error}).then(resolve,reject);
        let rows=(tables[table]||[]).filter(row=>call.filters.every(([key,value])=>row[key]===value));
        const [start,end]=call.range||[0,249];
        return Promise.resolve({data:rows.slice(start,end+1),error:null}).then(resolve,reject);
      }
    };
    return query;
  }};
  return client;
}
async function run(){
  const rows=Array.from({length:251},(_,i)=>({id:"p"+i,org_id:"org-a",name:"Produto "+i}));
  const client=mockClient({products:rows});
  assert.equal((await listProducts({client,orgId:"org-a"})).length,251);
  const branchClient=mockClient({products:[]});
  await listProducts({client:branchClient,orgId:"org-a",branchId:"11111111-1111-4111-8111-111111111111"});
  assert.equal(branchClient.calls[0].or,"branch_id.eq.11111111-1111-4111-8111-111111111111,branch_id.is.null");
  await saveProduct({client,orgId:"org-a",name:"Shampoo",sku:"SH-01",category:"Cabelo",costPrice:10,salePrice:25,stockQuantity:12,minStock:2});
  assert.equal(client.calls[2].payload.org_id,"org-a");
  assert.equal(client.calls[2].payload.stock_quantity,12);
  await saveProduct({client,orgId:"org-a",productId:"p1",name:"Shampoo novo",costPrice:12,salePrice:30,stockQuantity:8,minStock:1});
  assert.deepEqual(client.calls[3].filters,[["org_id","org-a"],["id","p1"]]);
  assert.ok(!("stock_quantity" in client.calls[3].payload),"Edição não pode alterar saldo fora de movimentação de estoque.");
  await setProductActive({client,orgId:"org-a",productId:"p1",active:false});
  assert.deepEqual(client.calls[4].payload,{active:false});
  const branchId="11111111-1111-4111-8111-111111111111";
  const scoped=mockClient({products:[{id:"p1",org_id:"org-a",branch_id:branchId}]});
  await saveProduct({client:scoped,orgId:"org-a",branchId,name:"Condicionador",costPrice:10,salePrice:20});
  assert.equal(scoped.calls[0].payload.branch_id,branchId,"novo produto deve pertencer à filial ativa");
  await saveProduct({client:scoped,orgId:"org-a",branchId,productId:"p1",name:"Condicionador",costPrice:10,salePrice:20});
  assert.equal(scoped.calls[1].or,"branch_id.eq."+branchId+",branch_id.is.null");
  await setProductActive({client:scoped,orgId:"org-a",branchId,productId:"p1",active:false});
  assert.equal(scoped.calls[2].or,"branch_id.eq."+branchId+",branch_id.is.null");
  await assert.rejects(()=>saveProduct({client,orgId:"org-a",name:"Shampoo",costPrice:-1,salePrice:25}),{name:"TypeError"});
  await assert.rejects(()=>saveProduct({client,orgId:"org-a",name:"Shampoo",costPrice:1,salePrice:25,sku:"x".repeat(65)}),{name:"TypeError"});
  await assert.rejects(()=>setProductActive({client,orgId:"org-a",productId:"missing",active:false}),/não foi encontrado/);
  const failing=mockClient({}, {code:"42501",message:"SQL privado"});
  await assert.rejects(()=>listProducts({client:failing,orgId:"org-a"}),e=>!e.message.includes("SQL privado"));
  const network=mockClient();
  network.from=()=>{throw new Error("network SQL secret");};
  await assert.rejects(()=>setProductActive({client:network,orgId:"org-a",productId:"p1",active:false}),e=>!e.message.includes("network SQL secret"));
  console.log("Testes do catálogo de produtos: OK");
}
run().catch(error=>{process.stderr.write(error.message+"\n");process.exitCode=1;});

import {prepareStockMovement,stockStatus,adjustStock} from "./stock.service.js";
const stockProduct={id:"p1",active:true,stock_quantity:5,min_stock:2};
assert.equal(stockStatus(stockProduct),"ok");
assert.equal(stockStatus({...stockProduct,stock_quantity:2}),"low");
assert.equal(stockStatus({...stockProduct,stock_quantity:0}),"empty");
assert.equal(prepareStockMovement({product:stockProduct,type:"out",quantity:"1.25",reason:"Consumo interno"}).next,3.75);
assert.equal(prepareStockMovement({product:stockProduct,type:"adjustment",quantity:"0",reason:"Contagem física"}).next,0);
assert.throws(()=>prepareStockMovement({product:stockProduct,type:"out",quantity:6,reason:"Consumo interno"}),/supera/);
assert.throws(()=>prepareStockMovement({product:stockProduct,type:"in",quantity:"",reason:"Compra"}));
assert.throws(()=>prepareStockMovement({product:stockProduct,type:"in",quantity:0.0001,reason:"Compra"}));
assert.equal(await adjustStock({client:{rpc:async(name,args)=>{assert.equal(name,"adjust_product_stock");assert.equal(args.p_product_id,"p1");assert.equal(args.p_quantity,2);return {data:{product_id:"p1",stock_quantity:7},error:null};}},product:stockProduct,type:"in",quantity:2,reason:"Compra"}),7);
await assert.rejects(()=>adjustStock({client:{rpc:async()=>({data:null,error:null})},product:stockProduct,type:"in",quantity:2,reason:"Compra"}),/sem confirmação/);
