/**
 * Testes da busca pública na tela inicial da cliente.
 * Responsabilidade: validar estados e escape dos resultados.
 */
import assert from "node:assert/strict";
import { renderHomeView } from "./homeView.js";

assert.ok(renderHomeView({ loading: true }).includes("Buscando salões publicados"));
assert.ok(renderHomeView({ error: "Falha <script>" }).includes("Falha &lt;script&gt;"));
assert.ok(renderHomeView({ salons: [] }).includes("Nenhum salão publicado"));
const html = renderHomeView({
  salons: [{
    display_name: "<img src=x>", branch_name: "Centro", city: "Três Lagoas", state: "MS",
    slug: "studio-centro", branch_id: "branch-1", org_id: "org-1", distance_km: 1.2
  }]
});
assert.ok(html.includes("&lt;img src=x&gt;"));
assert.ok(!html.includes("<img src=x>"));
assert.ok(html.includes('data-action="open-salon"'));
console.log("Testes da busca pública na tela inicial: OK");

const {customerGreeting,renderHomeHighlights}=await import("./homeView.js");
assert.equal(customerGreeting("Ana Maria",new Date(2026,10,30,8)),"Bom dia, Ana!");
assert.equal(customerGreeting("Ana",new Date(2026,10,30,14)),"Boa tarde, Ana!");
assert.equal(customerGreeting("Ana",new Date(2026,10,30,20)),"Boa noite, Ana!");
assert.match(renderHomeHighlights({next:{service_name:"Corte",salon_name:"Studio",starts_at:"2026-12-01T12:00:00Z"}}),/Corte/);
assert.match(renderHomeHighlights({offerNotices:[{id:"notice",title:"Novo cupom disponível"}]}),/data-notification-id="notice"/);
assert.match(renderHomeHighlights({appointmentError:true}),/Não foi possível consultar seus horários/);
assert.match(renderHomeView({city:"Três Lagoas",neighborhood:"Centro",query:"Studio"}),/value="Studio"/);
