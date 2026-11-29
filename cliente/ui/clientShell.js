/** Estrutura visual da Área da Cliente, independente da sessão e das consultas. */
import { renderPlatformThemeToggle } from "../../src/components/platform-appearance.js";
import { renderPlatformMark } from "../../src/components/platform-mark.js";
/** Recebe a marcação de uma tela já renderizada e compõe o layout global. */
export function renderClientShell(page,unreadCount=null){
  return '<div class="client-app-shell">' +
      '<header class="app-header"><div class="client-brand compact-brand">' + renderPlatformMark() + '<div><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div></div>' +
      '<div class="client-header-actions">'+renderCustomerBell(unreadCount)+renderPlatformThemeToggle()+'</div></header>' +
      '<div class="client-alert" data-notice role="status" hidden></div>' +
      '<main>' + page + '</main><div data-bottom-nav></div>' +
    '</div>';
}

/** Sino SVG compartilhando cores do tema; número exato na descrição acessível. */
export function customerBellLabel(count){return Number.isSafeInteger(count)&&count>=0?"Notificações: "+count+" não lidas":"Notificações";}
export function renderCustomerBell(count){const known=Number.isSafeInteger(count)&&count>0;return '<button type="button" class="icon-button client-notification-bell" data-action="notifications" aria-label="'+customerBellLabel(count)+'"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span class="client-unread-badge" data-customer-unread aria-hidden="true" '+(known?'':'hidden')+'>'+(known?Math.min(count,99)+(count>99?'+':''):'')+'</span></button>';}
export function updateCustomerBell(root,count){const button=root.querySelector(".client-notification-bell"),badge=button?.querySelector("[data-customer-unread]");if(!badge)return;button.setAttribute("aria-label",customerBellLabel(count));badge.hidden=!(Number.isSafeInteger(count)&&count>0);badge.textContent=badge.hidden?"":String(Math.min(count,99))+(count>99?"+":"");}
