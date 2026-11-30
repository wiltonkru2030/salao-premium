/** Página inicial: vitrine publicada, atalhos e informações privadas já autorizadas. */
import {escapeClientHtml as esc} from "./view-utils.js";
import {customerIcon as icon} from "./customerIcons.js";
export function customerGreeting(fullName,now=new Date()){
 const hour=now.getHours(),name=String(fullName||"").trim().split(/\s+/)[0];
 return (hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite")+(name?", "+name:"")+"!";
}
function dateLabel(value){const date=new Date(value);return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"}):"Horário indisponível";}
function distanceLabel(value){const n=Number(value);return Number.isFinite(n)&&n>=0?(n<1?"A menos de 1 km":"A "+n.toLocaleString("pt-BR",{maximumFractionDigits:1})+" km"):"";}
function salonCard(salon,action="open-salon"){
 const place=[salon.neighborhood,salon.city,salon.state].filter(Boolean).join(" · ");
 const distance=salon.distance_km==null?"":distanceLabel(salon.distance_km);
 return '<article class="salon-result-card"><div class="salon-result-main"><span class="salon-avatar">'+esc((salon.display_name||"S").slice(0,1).toUpperCase())+'</span><div><strong>'+esc(salon.display_name||"Salão")+'</strong><span>'+esc(salon.branch_name||"Unidade")+'</span><small>'+esc(place)+'</small>'+(distance?'<small>'+esc(distance)+'</small>':'')+'</div></div><button type="button" class="client-button compact" data-action="'+action+'" data-slug="'+esc(salon.slug)+'" data-branch-id="'+esc(salon.branch_id)+'" data-org-id="'+esc(salon.org_id)+'">Ver salão</button></article>';
}
export function renderHomeDirectory({salons=[],loading=false,error="",nearby=false}={}){
 const heading='<div class="section-heading"><h2>'+ (nearby?"Salões próximos":"Salões disponíveis")+'</h2><span class="muted">'+(loading?"":salons.length+" unidade(s)")+'</span></div>';
 if(loading)return heading+'<div class="empty-state"><span class="spinner" aria-hidden="true"></span><p>Buscando salões publicados…</p></div>';
 if(error)return heading+'<div class="empty-state"><h3>Não foi possível buscar salões</h3><p>'+esc(error)+'</p><button class="client-button compact" data-action="retry-salon-search">Tentar novamente</button></div>';
 if(!salons.length)return heading+'<div class="empty-state">'+icon("spark")+'<h3>Nenhum salão publicado nesta busca</h3><p>Experimente outra cidade ou termo. Só aparecem estabelecimentos com vitrine pública.</p></div>';
 return heading+'<div class="salon-result-list">'+salons.map(s=>salonCard(s)).join("")+'</div>';
}
export function renderHomeHighlights({next=null,appointmentLoading=false,appointmentError=false,favorites=[],favoritesLoading=false,favoritesError=false,offerNotices=[],offersLoading=false,offersError=false}={}){
 const appointment=appointmentLoading?'<p class="muted">Consultando seus horários…</p>':appointmentError?'<p class="muted">Não foi possível consultar seus horários.</p>':next?'<strong>'+esc(next.service_name||"Atendimento")+'</strong><span>'+esc(next.salon_name||"Salão")+'</span><small>'+esc(dateLabel(next.starts_at))+'</small>':'<p class="muted">Nenhum próximo horário marcado.</p>';
 const fav=favoritesLoading?'<p class="muted">Carregando favoritos…</p>':favoritesError?'<p class="muted">Favoritos indisponíveis.</p>':favorites.length?favorites.slice(0,2).map(s=>salonCard(s,"open-favorite")).join(""):'<p class="muted">Salve os salões que você mais gosta.</p>';
 const offers=offersLoading?'<p class="muted">Consultando avisos…</p>':offersError?'<p class="muted">Não foi possível consultar ofertas.</p>':offerNotices.length?offerNotices.slice(0,2).map(n=>'<button type="button" class="home-offer-row" data-action="open-customer-notification" data-notification-id="'+esc(n.id)+'">'+icon("ticket")+'<span><strong>'+esc(n.title||"Novo cupom disponível")+'</strong><small>Confira se a oferta continua disponível.</small></span>'+icon("arrow")+'</button>').join(""):'<p class="muted">Nenhum aviso de cupom recente.</p>';
 return '<section class="home-block"><div class="section-heading"><h2>Próximo agendamento</h2></div><article class="home-summary-card"><span class="home-icon">'+icon("calendar")+'</span><div class="home-summary-text">'+appointment+'</div><button type="button" class="client-button compact" data-action="home-appointments">Ver agenda</button></article></section>'+
 '<section class="home-block"><div class="section-heading"><h2>Seus favoritos</h2><button class="text-button" data-action="favorites">Ver todos</button></div><div class="home-favorites">'+fav+'</div></section>'+
 '<section class="home-block"><div class="section-heading"><h2>Ofertas e cupons</h2><button class="text-button" data-action="coupon-wallet">Ver cupons</button></div><div class="home-offers">'+offers+'</div></section>';
}
export function renderHomeView({locationLabel="Ative a localização ou escolha sua cidade",salons=[],loading=false,error="",query="",fullName="",now=new Date(),nearby=false,city="",neighborhood="",highlights={}}={}){
 return '<section class="page-content client-home"><div class="page-heading home-greeting"><span class="eyebrow">SEU MOMENTO DE CUIDADO</span><h1>'+esc(customerGreeting(fullName,now))+'</h1><p>'+esc(now.toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}))+' · Encontre seu próximo cuidado.</p></div>'+
 '<section class="home-location"><div class="location-card"><span class="home-icon">'+icon("pin")+'</span><div><span class="eyebrow">SUA REGIÃO</span><strong>'+esc(locationLabel)+'</strong></div><button type="button" class="client-button compact" data-action="locate">Usar GPS</button></div><details class="home-region-details"><summary>Escolher cidade ou bairro</summary><form class="manual-location-form" data-location-form><input name="city" maxlength="80" value="'+esc(city)+'" placeholder="Cidade" aria-label="Cidade" required><input name="neighborhood" maxlength="80" value="'+esc(neighborhood)+'" placeholder="Bairro (opcional)" aria-label="Bairro"><button class="client-button compact" type="submit">Usar esta região</button></form></details></section>'+
 '<form class="salon-search-form home-search" data-salon-search role="search"><label for="salon-search-query">Encontre um salão</label><div><span class="home-search-icon">'+icon("search")+'</span><input id="salon-search-query" type="search" name="query" maxlength="120" value="'+esc(query)+'" placeholder="Nome, unidade ou bairro…" autocomplete="off"><button class="client-button" type="submit">Buscar</button></div></form>'+
 '<div class="home-quick-links"><button data-action="home-appointments">'+icon("calendar")+'<span>Agenda</span></button><button data-action="favorites">'+icon("heart")+'<span>Favoritos</span></button><button data-action="coupon-wallet">'+icon("ticket")+'<span>Cupons</span></button></div>'+
 '<div data-home-directory aria-live="polite" aria-busy="'+loading+'">'+renderHomeDirectory({salons,loading,error,nearby})+'</div><div data-home-highlights>'+renderHomeHighlights(highlights)+'</div></section>';
}
