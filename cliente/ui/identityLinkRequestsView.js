/**
 * Tela: identityLinkRequestsView.js
 * Responsabilidade: exibir pedidos de associação de cadastro legado para consentimento.
 * Não consulta tabelas diretamente; recebe dados mínimos do serviço de identidade.
 * Nenhum identificador de cadastro operacional ou telefone completo é exibido.
 */
import { escapeClientHtml } from "./view-utils.js";

/**
 * Renderiza solicitações pendentes com dados mínimos e ação explícita de consentimento.
 * @param {{requests?:Array<object>,loading?:boolean}} options - Estado já carregado pelo serviço.
 * @returns {string} HTML seguro da tela de vínculos.
 */
export function renderIdentityLinkRequestsView({requests = [], loading = false, linkCode = null} = {}) {
  if (loading) {
    return '<section class="page-content"><div class="page-heading"><span class="eyebrow">SEGURANÇA DA CONTA</span><h1>Vínculos com salões</h1></div><p role="status">Carregando solicitações…</p></section>';
  }
  const code=linkCode&&Date.parse(linkCode.expiresAt)>Date.now()?'<label class="field-label" for="customer-link-code">Código de associação</label><input id="customer-link-code" readonly value="'+escapeClientHtml(linkCode.code)+'"><small>Válido até '+escapeClientHtml(new Date(linkCode.expiresAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))+'</small><button class="client-button" type="button" data-action="copy-identity-link-code">Copiar código</button>':'';
  const cards = requests.map(item => {
    const expiry = new Date(item.expiresAt).toLocaleString("pt-BR", {dateStyle:"short",timeStyle:"short"});
    const phone = item.phoneSuffix ? "Telefone terminado em ••" + escapeClientHtml(item.phoneSuffix) : "Telefone não informado";
    return '<article class="profile-card identity-link-card"><div><strong>' + escapeClientHtml(item.salonName) + '</strong><span>Cadastro: ' + escapeClientHtml(item.customerName) + '</span><small>' + phone + '</small><small>Expira em ' + escapeClientHtml(expiry) + '</small></div><button type="button" class="client-button primary compact" data-action="confirm-identity-link" data-request-id="' + escapeClientHtml(item.requestId) + '">Confirmar vínculo</button></article>';
  }).join("");
  return '<section class="page-content"><div class="page-heading"><span class="eyebrow">SEGURANÇA DA CONTA</span><h1>Vínculos com salões</h1><p>Confira os dados antes de permitir que seu cadastro antigo seja associado à sua conta.</p></div>' +
    '<div class="detail-card profile-form"><strong>Já é cliente de um salão?</strong><p>Gere um código e entregue somente ao salão de confiança. Ele poderá solicitar o vínculo, que você ainda precisará confirmar. O código dura 10 minutos e só pode ser usado uma vez.</p>'+code+'<button type="button" class="client-button primary" data-action="issue-identity-link-code">Gerar '+(code?'novo código':'código de associação')+'</button></div>'+
    (cards || '<div class="empty-state"><strong>Nenhuma solicitação pendente</strong><p>Quando um salão solicitar a associação de um cadastro antigo, ela aparecerá aqui para sua confirmação.</p></div>') +
    '<p class="client-note">Confirmar um vínculo não libera acesso a dados de outros salões. Você poderá acessar somente os dados permitidos daquele estabelecimento.</p></section>';
}
