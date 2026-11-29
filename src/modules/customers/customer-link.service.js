/** Associação de cadastro local por código descartável. O servidor valida papel, identidade e expiração. */
export async function requestCustomerLinkByCode({client,orgId,customerId,code}={}){
 const valid=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
 code=String(code??"").trim().toLowerCase();
 if(!client?.rpc||!valid(orgId)||!valid(customerId)||!valid(code))throw new Error("Confira o código de associação informado pela cliente.");
 const {data,error}=await client.rpc("request_customer_link_by_code",{p_org_id:orgId,p_customer_id:customerId,p_code:code});
 if(error?.code==="22023")throw new Error("Código inválido ou expirado. Peça um novo código.");
 if(error?.code==="23505")throw new Error("Este cadastro ou conta já possui vínculo neste salão.");
 if(error?.code==="42501")throw new Error("Você não tem permissão ou o cadastro está indisponível.");
 if(error||!valid(data))throw new Error("Não foi possível solicitar o vínculo. Tente novamente.");
 return data;
}
