/** Vitrine do salão: links HTTPS seguros, horários cadastrados e profissionais do catálogo. */
import {escapeClientHtml as esc} from "./view-utils.js";
import {customerIcon as icon} from "./customerIcons.js";
export function safePublicHttps(value,{instagram=false}={}){
 if(typeof value!=="string"||!value.trim())return null;
 try{const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password)return null;if(instagram&&!["instagram.com","www.instagram.com"].includes(url.hostname.toLowerCase()))return null;return url.href;}catch{return null;}
}
const DAYS=["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"];
function time(value){return typeof value==="string"&&/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?$/.test(value)?value.slice(0,5):null;}
export function renderPublicHours(rows){
 const hours=new Map();
 for(const row of Array.isArray(rows)?rows:[]){const day=Number(row.weekday),open=time(row.opens_at),close=time(row.closes_at);if(!Number.isInteger(day)||day<0||day>6||!open||!close||open>=close)continue;const ranges=hours.get(day)||[];ranges.push(open+" – "+close);hours.set(day,ranges);}
 if(!hours.size)return '<p class="muted">Horário de funcionamento não informado.</p>';
 return '<dl class="salon-hours">'+[1,2,3,4,5,6,0].filter(day=>hours.has(day)).map(day=>'<div><dt>'+DAYS[day]+'</dt><dd>'+esc(hours.get(day).join(" / "))+'</dd></div>').join("")+'</dl><p class="muted">Horários cadastrados pela unidade. Consulte a agenda para disponibilidade.</p>';
}
export function renderSalonProfileHeader({salon={},catalog=[],isFavorite=false,profileUnavailable=false}={}){
 const logo=safePublicHttps(salon.logo_url),cover=safePublicHttps(salon.cover_image_url),website=safePublicHttps(salon.website_url),instagram=safePublicHttps(salon.instagram_url,{instagram:true});
 const name=String(salon.display_name||"Salão"),phone=typeof salon.public_phone==="string"?salon.public_phone.trim():"",digits=phone.replace(/\D/g,"");
 const tel=/^\+?[\d\s().-]+$/.test(phone)&&[10,11,12,13].includes(digits.length)?(phone.startsWith("+")?"+":"")+digits:null;
 const link=(url,label)=>url?'<a class="client-button compact" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+label+'</a>':"";
 const image=(url,cls,alt)=>url?'<img class="'+cls+'" src="'+esc(url)+'" alt="'+alt+'" loading="lazy" referrerpolicy="no-referrer">':"";
 const professionals=[...new Map(catalog.filter(row=>row.professional_id&&row.professional_name).map(row=>[row.professional_id,row])).values()];
 const address=[salon.public_address,salon.neighborhood,salon.city,salon.state].filter(Boolean).join(" · ");
 return '<section class="salon-profile-hero"><div class="salon-cover">'+image(cover,"salon-cover-image","Foto de capa do salão")+'<span class="salon-cover-mark" aria-hidden="true">'+icon("spark")+'</span></div><div class="salon-hero-body"><div class="salon-identity"><span class="salon-profile-logo"><span aria-hidden="true">'+esc(name.slice(0,1).toUpperCase())+'</span>'+image(logo,"salon-logo-image","Logo do salão")+'</span><div><span class="eyebrow">VITRINE PUBLICADA</span><h1>'+esc(name)+'</h1><p>'+esc(salon.branch_name||"Unidade")+'</p></div></div><p>'+esc(salon.description||"Conheça os serviços desta unidade.")+'</p><div class="salon-hero-actions"><button type="button" class="client-button primary" data-action="jump-salon-booking" '+(catalog.length?"":"disabled")+'>Agendar horário</button><button type="button" class="client-button" aria-pressed="'+isFavorite+'" data-action="toggle-favorite" data-org-id="'+esc(salon.org_id||"")+'">'+icon("heart")+(isFavorite?"Remover favorito":"Favoritar")+'</button></div></div></section>'+
 '<section class="salon-info-card"><h2>Sobre a unidade</h2><p>'+icon("pin")+'<span>'+esc(address||"Endereço público não informado.")+'</span></p>'+(phone?'<p>Telefone público: '+esc(phone)+'</p>':'')+'<div class="salon-contact-links">'+(tel?'<a class="client-button compact" href="tel:'+esc(tel)+'">Ligar</a>':"")+link(instagram,"Instagram")+link(website,"Site")+'</div><details><summary>Horário de funcionamento</summary>'+renderPublicHours(salon.business_hours)+'</details>'+(profileUnavailable?'<p class="muted">Informações adicionais da vitrine ainda indisponíveis neste ambiente.</p>':'')+'</section>'+
 '<section class="salon-info-card"><h2>Profissionais</h2>'+(professionals.length?'<div class="salon-team">'+professionals.map(p=>'<article><span class="home-icon">'+icon("user")+'</span><div><strong>'+esc(p.professional_name)+'</strong>'+(p.specialty?'<small>'+esc(p.specialty)+'</small>':'')+'</div></article>').join("")+'</div>':'<p class="muted">Nenhum profissional disponível no catálogo publicado.</p>')+'</section>'+
 '<section class="salon-info-card"><h2>Cupons e ofertas</h2><p>Confira seus avisos de cupons ou informe um código ao escolher o serviço.</p><button type="button" class="client-button compact" data-action="notifications">'+icon("ticket")+'Ver meus avisos</button></section>';
}
