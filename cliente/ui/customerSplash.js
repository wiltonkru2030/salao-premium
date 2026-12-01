/** Tela de abertura compartilhada pelo fluxo de sessão, sem exibir dados pessoais. */
import {renderPlatformMark} from "../../src/components/platform-mark.js";
export function renderCustomerSplash(){
 return '<section class="customer-splash" role="status" aria-live="polite" aria-busy="true"><div class="customer-splash-center"><div class="customer-splash-mark">'+renderPlatformMark()+'</div><div class="customer-splash-wordmark"><strong>SALÃO PREMIUM</strong><small>ÁREA DA CLIENTE</small></div><div class="customer-splash-progress" aria-hidden="true"><span></span></div><p>Verificando sua conta…</p></div><footer>Seu momento de beleza começa aqui.</footer></section>';
}
