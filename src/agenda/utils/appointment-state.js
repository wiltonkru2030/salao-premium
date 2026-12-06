/** Ações da Agenda conforme o estado persistido. O banco continua sendo a autoridade. */
export function allowedAppointmentActions(status,role){
 if(role==="professional")return ["scheduled","confirmed","arrived","in_progress"].includes(status)?["open-order"]:[];
 switch(status){
  case "scheduled":return ["confirm","arrived","open-order","reschedule","cancel","delete"];
  case "confirmed":return ["arrived","open-order","reschedule","cancel","delete"];
  case "arrived":return ["open-order","cancel","delete"];
  case "in_progress":return ["open-order","cancel"];
  case "cancelled":case "no_show":return ["delete"];
  default:return [];
 }
}
export const canReschedule=status=>["scheduled","confirmed"].includes(status);
