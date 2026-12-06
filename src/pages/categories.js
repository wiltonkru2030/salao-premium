/**
 * Módulo: Categorias do catálogo.
 * Responsabilidade: administrar categorias de serviços e produtos por organização.
 * Integração: renomear categoria sincroniza os textos legados de serviços/produtos via RPC.
 * Segurança: somente owner/admin grava; leitura é limitada a membros do tenant pela RLS.
 */
import {supabase} from "../supabase/client.js";
import {state} from "../state.js";
import {bindCatalogSearch} from "../components/catalog-search.js";
import {head,toast,btn} from "../utils.js";
import {reportError} from "../utils/errors.js";
import {listCatalogCategories,saveCatalogCategory,setCatalogCategoryActive} from "../modules/catalog/categories.service.js";

import {renderCategoriesView} from "../modules/catalog/categories.view.js";
import {bindCategoryEvents} from "../modules/catalog/categories.controller.js";
import {createCatalogPageState} from "../modules/catalog/catalog-page-state.js";

const categoryPageState=createCatalogPageState();
const catalogContextKey=()=>JSON.stringify([state.user?.id,state.organization?.id,state.branch?.id,state.branch?.isAll===true,state.membership?.role]);
let selectedType="service";
const canManageCategories=()=>["owner","admin"].includes(state.membership?.role);

/**
 * Renderiza a página de administração das categorias.
 * @returns {string} HTML com abas, lista e ação de cadastro.
 */
export function categoriesPage() {
  return head("Categorias","Organize serviços e produtos em grupos reutilizáveis.",
    canManageCategories()?btn("＋ Nova categoria","open-category-modal","primary"):"")+
    '<div id="categories-manager"><div class="empty-state">Carregando categorias…</div></div>';
}

/** Atualiza a interface com os dados do contexto ativo. */
function renderCategoryManager(host,categories) {
  host.innerHTML=renderCategoriesView(categories,selectedType,canManageCategories());
}

/**
 * Carrega categorias de ambos os catálogos e conecta ações uma única vez.
 * @returns {Promise<void>} Atualiza a lista e trata falhas de leitura.
 */
export async function loadCategoriesPage() {
  const host=document.querySelector("#categories-manager");
  if(!host||!state.organization?.id)return;
  const orgId=state.organization.id;
  const branchId=state.branch?.id||null;
  if(!branchId&&state.branch?.isAll!==true){host.textContent="Selecione uma unidade ativa para consultar os cadastros.";return;}
  const request=categoryPageState.begin(host,orgId,catalogContextKey());
  host.textContent="Carregando categorias…";
  try {
    const categories=await listCatalogCategories({client:supabase,orgId});
    if(!categoryPageState.commit(host,request,catalogContextKey(),categories))return;
    renderCategoryManager(host,categories);
  } catch(error) {
    if(!categoryPageState.isCurrent(host,request,catalogContextKey()))return;
    reportError(error,{context:"Categorias > carregar",notify:false});
    if(["PGRST202","PGRST205","42P01","42883"].includes(error?.code)){
      host.innerHTML='<div class="empty-state" role="alert"><b>O módulo de categorias ainda não está disponível.</b><small>A estrutura do banco precisa ser atualizada. Os serviços e produtos existentes permanecem preservados.</small></div>';
      return;
    }
    host.innerHTML='<div class="empty-state">Não foi possível carregar as categorias. Tente novamente mais tarde.</div>';
    return;
  }
  bindCatalogSearch(host);
  bindCategoryEvents({
    host,client:supabase,categoryPageState,getOrgId:catalogContextKey,
    getSelectedType:()=>selectedType,setSelectedType:type=>{selectedType=type;},
    renderCategoryManager,canManageCategories,toast,reportError,
    saveCatalogCategory,setCatalogCategoryActive,loadCategoriesPage
  });
}
