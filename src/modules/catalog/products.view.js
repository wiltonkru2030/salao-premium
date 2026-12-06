/**
 * Interface de produtos e estoque.
 * Responsabilidade: gerar marcação segura, sem consultas ou eventos.
 */
import { esc } from "../../utils.js";
import {stockStatus} from "./stock.service.js";
import {renderCatalogSearch} from "../../components/catalog-search.js";
const money=value=>Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
/**
 * Renderiza produtos, categorias e ações conforme permissão visual.
 * @param {Array<object>} products Produtos do estabelecimento.
 * @param {Array<object>|null} productCategories Categorias disponíveis.
 * @param {boolean} canManage Permissão de gerenciamento.
 * @returns {string} Marcação da listagem e modal.
 */
export function renderProductsView(products,productCategories,canManage=false) {
  if(!Array.isArray(products))throw new TypeError("Lista de produtos inválida.");
  const cards=products.map(product=>{
    const stock=stockStatus(product);
    const actions=canManage
      ? '<button class="btn secondary" type="button" data-edit-product="'+esc(product.id)+'">Editar</button>'+
        '<button class="btn secondary" type="button" data-toggle-product="'+esc(product.id)+'" data-active="'+(product.active?"true":"false")+'">'+(product.active?"Inativar":"Reativar")+'</button>'
      : "";
    return '<article class="record-card" data-catalog-row data-catalog-active="'+String(product.active)+'" data-catalog-text="'+esc([product.name,product.sku,product.category,money(product.sale_price)].join(" "))+'"><span class="record-main"><b>'+esc(product.name)+'</b>'+
      '<small>'+esc(product.sku||"Sem SKU")+' · '+esc(product.category||"Sem categoria")+'</small>'+
      '<small>Estoque: '+Number(product.stock_quantity)+' · Mínimo: '+Number(product.min_stock)+'</small>'+(product.active&&stock!=="ok"?'<small class="status-pill inactive">'+(stock==="empty"?"Sem estoque":"Estoque mínimo atingido")+'</small>':'')+'</span>'+
      '<span class="record-trailing"><b>'+money(product.sale_price)+'</b>'+
      '<small class="status-pill '+(product.active?"active":"inactive")+'">'+(product.active?"Ativo":"Inativo")+'</small>'+actions+'<button class="btn secondary" type="button" data-stock-product="'+esc(product.id)+'">Movimentações</button>'+
      '</span></article>';
  }).join("");

  return (
    '<dialog class="sp-modal" id="product-create-modal" aria-labelledby="product-modal-title">'+
      '<div class="sp-modal-shell"><header class="sp-modal-head"><div><h2 id="product-modal-title">Novo produto</h2><p>Defina dados comerciais e estoque inicial.</p></div>'+
      '<button class="sp-modal-close" type="button" data-close-product-modal aria-label="Fechar">×</button></header>'+
      '<form id="product-create-form"><input type="hidden" name="product_id"><div class="sp-modal-body">'+
      '<label class="sp-span">Nome do produto<input name="name" required maxlength="120" placeholder="Nome do produto"></label>'+
      '<label>SKU / Código<input name="sku" maxlength="64" placeholder="Código interno"></label>'+
      (Array.isArray(productCategories)
        ? '<label>Categoria<select name="category"><option value="">Sem categoria</option>'+productCategories.map(category=>'<option value="'+esc(category.name)+'">'+esc(category.name)+'</option>').join("")+'</select></label>'
        : '<label>Categoria<input name="category" maxlength="80" placeholder="Categoria (opcional)"></label>')+
      '<label>Custo (R$)<input name="cost_price" type="text" inputmode="decimal" data-mask="currency" value="0,00"></label>'+
      '<label>Preço de venda (R$)<input name="sale_price" type="text" inputmode="decimal" data-mask="currency" value="0,00"></label>'+
      '<label>Estoque inicial / atual<input name="stock_quantity" type="number" min="0" step="0.001" value="0"></label>'+
      '<label>Estoque mínimo<input name="min_stock" type="number" min="0" step="0.001" value="0"></label>'+
      '<p class="sp-span muted">Ao editar um produto, o saldo atual fica bloqueado. Ajustes de estoque devem ser lançados em Movimentações para preservar o histórico.</p>'+
      '</div><footer class="sp-modal-foot"><button class="btn secondary" type="button" data-close-product-modal>Cancelar</button>'+
      '<button class="btn primary" type="submit">Cadastrar produto</button></footer></form></div></dialog>'+
    '<dialog class="sp-modal" id="stock-movement-modal" aria-labelledby="stock-modal-title"><div class="sp-modal-shell">'+
    '<header class="sp-modal-head"><div><h2 id="stock-modal-title">Movimentações de estoque</h2><p data-stock-name></p></div><button type="button" class="sp-modal-close" data-close-stock aria-label="Fechar">×</button></header>'+
    '<div class="sp-modal-body"><div class="sp-span setting-row"><span>Saldo atual</span><b data-stock-balance></b></div>'+
    '<form id="stock-movement-form" class="sp-span form-grid"><input type="hidden" name="product_id">'+
    '<label>Tipo<select name="movement_type"><option value="in">Entrada</option><option value="out">Saída</option><option value="adjustment">Ajustar saldo final</option></select></label>'+
    '<label>Quantidade / saldo final<input name="quantity" type="number" min="0" step="0.001" required></label>'+
    '<label class="sp-span">Motivo<textarea name="reason" required minlength="3" maxlength="240" rows="2"></textarea></label>'+
    '<p class="sp-span muted">Ajuste define o saldo final contado. Entrada e saída somam ou subtraem do saldo atual.</p><button class="btn primary" type="submit">Registrar movimentação</button></form>'+
    '<section class="sp-span"><h3>Últimas 50 movimentações</h3><div data-stock-history></div></section></div></div></dialog>'+
    '<div class="notice">Produtos ativos no mínimo ou sem estoque: '+products.filter(p=>p.active&&stockStatus(p)!=="ok").length+'</div>'+
    renderCatalogSearch("Buscar produto, SKU ou categoria",products.length)+
    '<div class="record-list">'+(cards||'<div class="empty-state">Nenhum produto cadastrado.</div>')+'</div>');
}
