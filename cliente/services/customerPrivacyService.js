/** Privacidade: registra somente o tipo de solicitação. Titularidade é determinada pelo banco. */
const KINDS=new Set(["access","correction","deletion"]);
const STATUS=new Set(["pending","in_review","completed","declined"]);
function valid(row){return row&&typeof row.id==="string"&&KINDS.has(row.kind)&&STATUS.has(row.status)&&Number.isFinite(Date.parse(row.created_at));}
function failure(error){return new Error(["PGRST202","42883"].includes(error?.code)?"O registro de solicitações de privacidade ainda não está disponível neste ambiente.":"Não foi possível confirmar a solicitação. Tente novamente.");}
export async function listPrivacyRequests({client}={}){
 if(typeof client?.rpc!=="function")throw failure();
 const {data,error}=await client.rpc("list_my_customer_privacy_requests");
 if(error||!Array.isArray(data)||!data.every(valid))throw failure(error);
 return data;
}
export async function requestPrivacy({client,kind}={}){
 if(typeof client?.rpc!=="function"||!KINDS.has(kind))throw new TypeError("Solicitação inválida.");
 const {data,error}=await client.rpc("request_customer_privacy",{p_kind:kind});
 if(error||!valid(data)||data.kind!==kind)throw failure(error);
 return data;
}
