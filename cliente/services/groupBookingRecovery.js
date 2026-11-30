/** Guarda somente a chave opaca de confirmação por conta, nunca horários, cupons ou dados pessoais. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=id=>"salao-premium:customer-group-pending:v1:"+id;
export function readGroupRequest(userId,storage=globalThis.localStorage){
 if(!UUID.test(userId||""))return null;
 const value=storage?.getItem(key(userId));return UUID.test(value||"")?value:null;
}
export function rememberGroupRequest(userId,requestId,storage=globalThis.localStorage){
 if(!UUID.test(userId||"")||!UUID.test(requestId||""))throw new Error("Solicitação inválida.");
 try{const old=readGroupRequest(userId,storage);if(old&&old!==requestId)throw Error("pending");storage.setItem(key(userId),requestId);if(readGroupRequest(userId,storage)!==requestId)throw Error("storage");}catch{throw new Error("Não foi possível proteger a confirmação neste navegador. Confira se existe uma seleção pendente na agenda.");}
}
export function forgetGroupRequest(userId,requestId,storage=globalThis.localStorage){
 if(readGroupRequest(userId,storage)===requestId)storage.removeItem(key(userId));
}
