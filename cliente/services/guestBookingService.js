/** Reservas de terceiros: a conta autenticada é responsável pelo agendamento,
 * mas nunca recebe acesso ao perfil ou histórico da pessoa atendida.
 */
import {validateHoldId} from "../utils/appointmentHoldUtils.js";
import {validateAccessPhone} from "../utils/customer-pin-fields.js";
import {SUPABASE_URL} from "../../src/supabase/config.js";
export const guestBookingAvailable=import.meta.env?.VITE_QA_BUILD==="true"&&SUPABASE_URL==="https://eaiutjqvyesboldcznyr.supabase.co";
export function validateGuestRecipient({name,phone}={}){
 const clean=String(name||"").trim().replace(/\s+/g," ");
 if(clean.length<2||clean.length>120)throw new Error("Informe o nome completo da pessoa.");
 return {kind:"guest",name:clean,phone:validateAccessPhone(phone),ready:true};
}
/** Confirma a reserva existente por RPC atômica, sem consultar cliente pelo telefone. */
export async function confirmGuestBooking({client,holdId,recipient}={}){
 if(!guestBookingAvailable)throw new Error("Agendamento para outra pessoa ainda está em homologação.");
 const id=validateHoldId(holdId),guest=validateGuestRecipient(recipient);
 const {data,error}=await client.rpc("confirm_customer_guest_booking",{p_hold_id:id,p_name:guest.name,p_phone:guest.phone});
 if(error)throw new Error("Não foi possível confirmar este atendimento. Confira o horário e os dados.");
 return validateHoldId(data);
}
/** Lista somente agendamentos específicos efetuados pela própria conta. */
export async function listGuestBookings({client}={}){
 if(!guestBookingAvailable)return [];
 const rows=[],size=250;
 for(let offset=0;;offset+=size){
  const {data,error}=await client.rpc("get_my_guest_bookings").order("starts_at",{ascending:false}).order("appointment_id",{ascending:false}).range(offset,offset+size-1);
  if(error||!Array.isArray(data))throw new Error("Não foi possível consultar os atendimentos agendados para outras pessoas.");
  rows.push(...data);if(data.length<size)return rows;
 }
}
