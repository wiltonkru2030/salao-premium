/** RPC única: não faz várias gravações independentes nem confia em preço fornecido pelo navegador. */
import {groupBookingPayload} from "../utils/group-booking.js";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function bookCustomerServiceGroup({client,orgId,branchId,requestId,items}={}){
 if(!client?.rpc||![orgId,branchId,requestId].every(x=>typeof x==="string"&&UUID.test(x)))throw new TypeError("Seleção de agendamento inválida.");
 const payload=groupBookingPayload(items);
 const uncertain=()=>Object.assign(new Error("Não foi possível confirmar a resposta. Tente novamente com a mesma seleção; não crie outro agendamento antes de conferir sua agenda."),{uncertain:true});
 let response;try{response=await client.rpc("book_customer_service_group",{p_org_id:orgId,p_branch_id:branchId,p_request_id:requestId,p_items:payload});}catch{throw uncertain();}
 const {data,error}=response||{};
 if(error){const messages={"23P01":"Um dos horários não está mais disponível. Consulte os horários novamente.","22023":"A seleção, duração, valor ou cupom mudou. Confira os serviços.","42501":"Sua conta não está autorizada a realizar este agendamento.","PGRST202":"Agendamento múltiplo ainda indisponível neste ambiente."};if(messages[error.code])throw new Error(messages[error.code]);throw uncertain();}
 if(!data||!UUID.test(data.group_id)||!Array.isArray(data.appointment_ids)||data.appointment_ids.length!==items.length||!data.appointment_ids.every(id=>UUID.test(id))||!Number.isFinite(Number(data.total)))throw uncertain();
 return data;
}

/** A consulta não cria atendimentos. Encerrar a chave impede confirmação atrasada. */
export async function resolveCustomerGroupBooking({client,requestId,abandon=false}={}){
 if(!client?.rpc||!UUID.test(requestId||"")||typeof abandon!=="boolean")throw new TypeError("Solicitação inválida.");
 const {data,error}=await client.rpc("resolve_customer_group_booking",{p_request_id:requestId,p_abandon:abandon});
 if(error||!["confirmed","not_found","abandoned"].includes(data?.status)||data.status==="confirmed"&&!UUID.test(data.booking?.group_id||""))throw new Error("Não foi possível conferir a confirmação. Tente novamente.");
 return data;
}
