# Módulo Catálogo — Serviços, Produtos e Categorias

Revisão: 24/11/2026. Contrato de manutenção; código localizado não significa homologação. Ver [README mestre](../../../README.md).

## Responsabilidade e arquivos

- Entrada: `src/pages/services.js, src/pages/products.js, src/pages/categories.js`.
- Serviços e componentes: services.service.js: listServices/saveService/setServiceActive; products.service.js: listProducts/saveProduct/setProductActive; categories.service.js: listCatalogCategories/saveCatalogCategory/setCatalogCategoryActive.
- Dados e contratos: services, products, catalog_categories; save_catalog_category e set_catalog_category_active.

## Segurança e permissões

Leitura limitada ao tenant e à unidade aplicável; serviços/produtos são gravados sob RLS de owner/admin e categorias por RPC. Preservar registros referenciados mediante inativação. Não alterar estoque de forma incompatível com os fluxos financeiros.

## Regras e integrações

Preço, duração, categoria, profissional habilitado, imagem/descrição, comissão de produto e catálogo por filial. Validar edição, inativação, máscaras e disponibilidade. Ajuste de estoque deve preservar trilha e regras do servidor.

## Padrão obrigatório

Separar apresentação, CSS, eventos, serviços, regras e consultas. Documentar arquivos e funções importantes com responsabilidade, entradas/saídas, erros, validações e efeitos. Usar CSS global, modais/listas visuais, máscaras aplicáveis, carregamento discreto e mensagens pt-BR. Preservar dados e tratar falhas de rede, sessão, concorrência e permissões.

## Testes e aceite

Scripts da raiz (via npm run): test:catalog-services test:catalog-products test:catalog-categories test:catalog-page-state test:sql-catalog-categories test:sql-branch-service-catalog. Executar build e auditoria de estrutura/CSS. Testar em QA com perfis autorizados e negados, dois tenants, filiais distintas, dados controlados e interface desktop/mobile. Não executar escritas de teste em produção. Não marcar concluído sem evidências.

## Etapa 08 — Revisão dos cadastros
Clientes, profissionais, serviços, produtos e categorias passaram a usar o filtro local compartilhado `src/components/catalog-search.js`, com texto normalizado, pesquisa por telefone sem pontuação, situação e contagem de resultados. Dados de credenciais não entram no índice de busca. Serviços e produtos consultam a unidade selecionada e itens compartilhados; novos serviços em unidade específica usam essa unidade, sem transferir registros existentes. Listas de catálogo verificam usuário, organização, unidade, seleção global e papel antes de aceitar respostas. Gravações de serviços/produtos exigem retorno de identificador; nenhuma alteração de saldo existente é permitida no cadastro de produto. Inativação preserva histórico. Contatos profissionais recebem validação adicional.

**Bloqueio confirmado em 06/12/2026:** a tabela `public.catalog_categories` e os RPCs de categorias não existem em produção; tabela e RPC de gravação também ausentes em QA. A migração `supabase/migrations/20261120074000_catalog_categories.sql` existe no Git, mas deve ser reconciliada com o histórico remoto e validada em QA antes da produção (etapa 13). O catálogo mantém o campo textual legado quando a tabela está ausente; a página Categorias explica a indisponibilidade. O banco tem índice único de SKU por organização; não impor unicidade de nomes/telefones indiscriminadamente (homônimos e contatos compartilhados são possíveis). Não foi alterado o banco.

Pendências de aceite: edição transacional de serviços vinculados a profissionais existentes (interface ainda informa a limitação), paginação integral da equipe, revisão de duplicidades com critérios de negócio, validação em navegador autenticado e aplicação da migração de categorias. Os testes simulados não certificam a operação real sob RLS.
