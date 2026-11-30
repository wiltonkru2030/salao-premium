/** Leituras silenciosas do painel: mantêm versões de operações e conteúdo até confirmação.
 * Um carregamento explícito invalida a leitura silenciosa anterior sem bloquear a navegação.
 */
export function beginPanelRead(host,{silent=false,canCommit=()=>true}={}){
 if(!host||silent&&host.dataset.panelLoading==="true")return null;
 const request=String(Number(host.dataset.panelRequest||0)+(silent?0:1));
 if(!silent){host.dataset.panelRequest=request;host.dataset.panelLoading="true";delete host._panelMarkup;}
 const current=()=>host.isConnected&&(host.dataset.panelRequest||"0")===request&&(!silent||canCommit());
 return {current,finish(){if(!silent&&host.dataset.panelRequest===request)host.dataset.panelLoading="false";}};
}
/** Compara HTML produzido, não o DOM modificado por filtros ou controles. */
export function commitPanelMarkup(host,html,{silent=false}={}){
 if(silent&&host._panelMarkup===html)return false;
 host.innerHTML=html;host._panelMarkup=html;return true;
}
/** A atualização não entra em um formulário submetido, mesmo com foco fora dele. */
export function panelOperationPending(host){
 return !host||host.dataset.panelLoading==="true"||!!host.querySelector('button:disabled[data-sync-pending],button:disabled[type="submit"],button:disabled[data-pay-commissions],button:disabled[data-delete-commission-rule],button:disabled[data-action="cancel-comanda"]');
}
