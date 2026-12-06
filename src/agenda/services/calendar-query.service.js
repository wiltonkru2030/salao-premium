/**
 * Consulta de calendário: profissionais, bloqueios e agendamentos por organização e unidade.
 * Não manipula interface nem estado global.
 */
import {listAppointments} from "./agenda.service.js";
import {readFinancePages} from "../../modules/finance/finance-pagination.js";
/**
 * Carrega dados do intervalo visível.
 * @param {object} options Cliente, organização, unidade e intervalo.
 * @returns {Promise<object>} Dados completos ou erro de consulta.
 */
export async function fetchAgendaCalendar({client,orgId,branchId,start,end}) {
 if(!client?.from||!orgId||!(start instanceof Date)||!(end instanceof Date)||!(end>start))throw new TypeError("Contexto da agenda inválido.");
 const scoped=(table,fields)=>{
  let query=client.from(table).select(fields).eq('org_id',orgId);
  if(branchId)query=query.or('branch_id.eq.'+branchId+',branch_id.is.null');
  return query;
 };
 const [professionals,appointments,blocks]=await Promise.all([
  readFinancePages(()=>scoped('professionals','id,name,color,active,branch_id').eq('active',true).order('name').order('id')),
  listAppointments({client,orgId,branchId,startAt:start.toISOString(),endAt:end.toISOString()}),
  readFinancePages(()=>scoped('appointment_blocks','id,professional_id,starts_at,ends_at,reason')
   .lt('starts_at',end.toISOString()).gt('ends_at',start.toISOString()).order('starts_at').order('id'))
 ]);
 return {professionals,appointments,blocks};
}
