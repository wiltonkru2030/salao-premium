/** Módulo Recuperar. Responsabilidade: consultar snapshots da lixeira e eventos de auditoria, exibir detalhes e solicitar restauração/exclusão segura via RPC. */
import { supabase } from "../supabase/client.js";
import { state } from "../state.js";
import { head, esc, toast } from "../utils.js";
import { reportError } from "../utils/errors.js";

import {readFinancePages} from "../modules/finance/finance-pagination.js";
const contextKey=()=>JSON.stringify([state.organization?.id,state.user?.id,state.membership?.role]);
const canRecover=()=>["owner","admin"].includes(state.membership?.role);
const actionLabel={INSERT:"Criou",UPDATE:"Atualizou",DELETE:"Excluiu",RESTORE:"Restaurou",PERMANENT_DELETE:"Exclusão permanente"};
const dateTime=value=>new Date(value).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
/** Renderiza a página de recuperação e auditoria da organização ativa. */
export function recycleBinPage(){
 return head("Recuperar","Consulte exclusões realizadas nos últimos 30 dias, veja o histórico e restaure registros.")+

  '<div id="recycle-bin-manager"><div class="empty-state">Carregando lixeira e auditoria…</div></div>';
}
function actorName(actorId,map){
 if(!actorId)return "Sistema";
 return map.get(actorId)||"Usuário";
}
function renderDetailsModal(group,profiles){
 const first=group.entries[0];
 const details=group.entries.map(entry=>{
  const pairs=Object.entries(entry.row_data||{}).filter(([key])=>!/(password|senha|secret|token|hash|credential|pin)/i.test(key));
  return '<section class="recycle-item-detail"><h3>'+esc(entry.description)+
'</h3><div class="recycle-detail-meta"><span>'+esc(entry.entity_table)+
'</span><span>ID: '+esc(entry.entity_id)+
'</span></div>'+

   '<dl>'+pairs.map(([key,value])=>'<div><dt>'+esc(key)+
'</dt><dd>'+esc(typeof value==="object"&&value!==null?JSON.stringify(value):String(value??"—"))+
'</dd></div>').join("")+
'</dl></section>';
 }).join("");
 return '<dialog class="sp-modal recycle-dialog" id="recycle-details-dialog" aria-labelledby="recycle-details-title"><section class="recycle-modal">'+

  '<header><div><small>RECUPERAR · DETALHES</small><h2 id="recycle-details-title">Dados excluídos</h2></div><button type="button" class="icon-btn" data-action="close-recycle-modal" aria-label="Fechar">×</button></header>'+

  '<div class="recycle-modal-meta"><div><span>Excluído por</span><b>'+esc(actorName(first.deleted_by,profiles))+
'</b></div><div><span>Data e hora</span><b>'+dateTime(first.deleted_at)+
'</b></div><div><span>Disponível até</span><b>'+dateTime(first.expires_at)+
'</b></div><div><span>Registros nesta operação</span><b>'+group.entries.length+
'</b></div></div>'+

  '<div class="recycle-modal-content">'+details+
'</div>'+

  '<footer><button type="button" class="btn secondary" data-action="close-recycle-modal">Fechar</button><button type="button" class="btn secondary" data-recycle-delete="'+group.id+
'">Excluir permanentemente</button><button type="button" class="btn primary" data-recycle-restore="'+group.id+
'">Restaurar dados</button></footer>'+

  '</section></dialog>';
}
function renderPage(host,groups,events,profiles){
 const deletedCount=groups.reduce((sum,g)=>sum+g.entries.length,0);
 host.innerHTML=`
 <section class="settings-card recycle-summary"><div><span class="eyebrow">LIXEIRA</span><h2>${deletedCount} registro(s) disponíveis</h2><p>${canRecover()?"Os snapshots ficam disponíveis por 30 dias após a exclusão.":"Seu perfil pode consultar a auditoria, mas não restaurar ou excluir registros."}</p></div></section><div class="section-title"><h2>Itens excluídos</h2><span class="result-count">${groups.length} operação(ões)</span></div><div class="record-list">
 ${groups.map(group=>{
  const first=group.entries[0];
  const names=group.entries.map(e=>e.entity_table).filter((v,i,a)=>a.indexOf(v)===i).join(", ");
  return '<button class="record-card" data-recycle-open="'+group.id+'"><span class="record-main"><b>'+esc(group.entries.length+' registro(s) · '+names)+'</b><small>'+esc(first.description)+'</small><small>Excluído por '+esc(actorName(first.deleted_by,profiles))+' · '+dateTime(first.deleted_at)+'</small></span><span class="record-trailing"><small>Expira em</small><b>'+new Date(first.expires_at).toLocaleDateString("pt-BR")+'</b></span><span class="record-chevron">›</span></button>';
 }).join("")||(canRecover()?'<div class="empty-state">A lixeira está vazia.</div>':'<div class="empty-state">Acesso à lixeira restrito à administração.</div>')}
 </div><div class="section-title section-title--spaced"><h2>Histórico de operações</h2><span class="result-count">Últimas 100 ações</span></div><div class="record-list">
 ${events.map(event=>'<article class="record-card"><span class="record-main"><b>'+esc(actionLabel[event.action]||event.action)+' · '+esc(event.table_name)+'</b><small>'+esc(event.description)+'</small><small>'+esc(actorName(event.actor_id,profiles))+' · '+dateTime(event.occurred_at)+'</small></span><span class="record-trailing"><small>'+esc(event.actor_role||"Sistema")+'</small><small>'+esc(event.record_id||"—")+'</small></span></article>').join("")||'<div class="empty-state">Nenhuma operação registrada.</div>'}
 </div><div id="recycle-modal-root"></div>`;

}
/** Consulta snapshots e eventos de auditoria do tenant e conecta ações seguras de restauração. */
export async function loadRecycleBinPage(){
 const host=document.querySelector("#recycle-bin-manager");
 if(!host||!state.organization?.id)return;
 const orgId=state.organization.id,context=contextKey(),request=String(Number(host.dataset.request||0)+1);
 host.dataset.request=request;host._recycleSnapshot=null;
 const current=()=>host.isConnected&&state.page==="Recuperar"&&context===contextKey()&&request===host.dataset.request;
 host.textContent="Carregando lixeira e auditoria…";
 if(!canRecover()&&state.membership?.role!=="manager"){host.textContent="Seu perfil não possui acesso à recuperação ou auditoria.";return;}
 try{
  const cutoff=new Date().toISOString();
  const [rows,auditResult]=await Promise.all([
   canRecover()?readFinancePages(()=>supabase.from("recycle_bin").select("id,org_id,entity_table,entity_id,description,row_data,deleted_by,deleted_role,deleted_at,expires_at,delete_group,status").eq("org_id",orgId).eq("status","active").gt("expires_at",cutoff).order("deleted_at",{ascending:false}).order("id")):Promise.resolve([]),
   supabase.from("audit_events").select("id,action,table_name,record_id,description,actor_id,actor_role,occurred_at").eq("org_id",orgId).order("occurred_at",{ascending:false}).order("id").limit(100)
  ]);
  if(auditResult.error)throw auditResult.error;
  if(!current())return;
  const events=auditResult.data||[];
  const ids=[...new Set([...rows.map(r=>r.deleted_by),...events.map(e=>e.actor_id)].filter(Boolean))];
  const profiles=new Map();
  for(let i=0;i<ids.length;i+=100){
   const result=await supabase.from("profiles").select("id,full_name").in("id",ids.slice(i,i+100));
   if(result.error)throw result.error;
   for(const p of result.data||[])profiles.set(p.id,p.full_name);
  }
  if(!current())return;
  const grouped=new Map();
  for(const row of rows){
   const current=grouped.get(row.delete_group)||{id:row.delete_group,entries:[]};
   current.entries.push(row);grouped.set(row.delete_group,current);
  }
  const groups=[...grouped.values()].sort((a,b)=>new Date(b.entries[0].deleted_at)-new Date(a.entries[0].deleted_at));
  renderPage(host,groups,events,profiles);
  host._recycleSnapshot={groups,profiles,context,request};
  if(host.dataset.bound!=="true"){
   host.dataset.bound="true";
   host.addEventListener("click",async event=>{
    const snapshot=host._recycleSnapshot;
    const valid=()=>host.isConnected&&state.page==="Recuperar"&&canRecover()&&snapshot&&snapshot===host._recycleSnapshot&&snapshot.context===contextKey()&&snapshot.request===host.dataset.request;
    if(!valid()||host.dataset.recycleBusy==="true")return;
    const open=event.target.closest("[data-recycle-open]");
    if(open){
     const group=snapshot.groups.find(g=>g.id===open.dataset.recycleOpen);
     if(!group)return;
     host.querySelector("#recycle-modal-root").innerHTML=renderDetailsModal(group,snapshot.profiles);
     host.querySelector("#recycle-details-dialog").showModal();return;
    }
    const dialog=host.querySelector("#recycle-details-dialog");
    if(event.target===dialog||event.target.closest('[data-action="close-recycle-modal"]')){dialog?.close();return;}
    const restore=event.target.closest("[data-recycle-restore]"),remove=event.target.closest("[data-recycle-delete]");
    const button=restore||remove;
    if(!button||button.disabled)return;
    const groupId=restore?restore.dataset.recycleRestore:remove.dataset.recycleDelete;
    const group=snapshot.groups.find(g=>g.id===groupId);
    if(!group||group.entries.some(e=>Date.parse(e.expires_at)<=Date.now())){toast("Esta operação não está mais disponível.");await loadRecycleBinPage();return;}
    if(!window.confirm(restore?"Restaurar todos os registros desta operação?":"Excluir permanentemente os snapshots desta operação? Esta ação não pode ser desfeita."))return;
    if(!valid())return;
    host.dataset.recycleBusy="true";button.disabled=true;
    try{
     const {data,error}=await supabase.rpc(restore?"restore_recycle_bin_group":"permanently_delete_recycle_bin_group",{p_group_id:groupId});
     if(error)throw error;
     if(!Number.isSafeInteger(data)||data<=0)throw new Error("O servidor não confirmou a operação. Confira a lixeira.");
     if(valid()){dialog?.close();toast(data+(restore?" registro(s) restaurado(s).":" snapshot(s) removido(s) permanentemente."),{kind:"success"});await loadRecycleBinPage();}
    }catch(error){if(valid())reportError(error,{context:restore?"Recuperar > restaurar registros":"Recuperar > excluir snapshots permanentemente"});}
    finally{delete host.dataset.recycleBusy;if(button.isConnected)button.disabled=false;}
   });
  }
 }catch(error){
  if(!current())return;
  reportError(error,{context:"Recuperar > carregar lixeira e auditoria"});
  host.innerHTML='<div class="empty-state"><b>Não foi possível carregar Recuperar.</b><small>Verifique sua permissão e tente novamente.</small></div>';
 }
}
