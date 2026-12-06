# Módulo Financeiro

Revisão: 24/11/2026. Contrato de manutenção; código localizado não significa homologação. Ver [README mestre](../../../README.md).

## Responsabilidade e arquivos

- Entrada: `src/pages/finance.js`.
- Serviços e componentes: finance.service.js: fetchFinanceWorkspace, consulta movimentos e compromissos.
- Dados e contratos: cash_movements, expenses.

## Segurança e permissões

Consultas por tenant e filial aplicável sob RLS; não conceder acesso financeiro por interface.

## Regras e integrações

Separar entradas/saídas efetivas de despesas pendentes; filtrar período e unidade, paginar, conferir totais e estados vazios. Não confundir receita, lucro, saldo de caixa e contas a pagar.

## Padrão obrigatório

Separar apresentação, CSS, eventos, serviços, regras e consultas. Documentar arquivos e funções importantes com responsabilidade, entradas/saídas, erros, validações e efeitos. Usar CSS global, modais/listas visuais, máscaras aplicáveis, carregamento discreto e mensagens pt-BR. Preservar dados e tratar falhas de rede, sessão, concorrência e permissões.

## Testes e aceite

Scripts da raiz (via npm run): test:finance-service test:finance-pagination test:cash. Executar build e auditoria de estrutura/CSS. Testar em QA com perfis autorizados e negados, dois tenants, filiais distintas, dados controlados e interface desktop/mobile. Não executar escritas de teste em produção. Não marcar concluído sem evidências.

## Etapa 11 — Financeiro, Despesas, Vendas e Relatórios
O Financeiro usa mês selecionado e escopo explícito de unidade, apresenta recebimentos líquidos de comandas (entradas menos estornos no caixa), entradas, saídas, resultado dos movimentos e gráfico diário. Despesas pagas fora do caixa não são somadas às saídas do caixa. Despesas pendentes incluem todos os vencimentos; vencidas são subconjunto, não valor adicional. O saldo de movimentos não é lucro contábil nem saldo bancário. Não há DRE certificada, custo integral de serviços, impostos ou conciliação bancária nesta implementação.

Vendas consulta todas as páginas do mês e relacionamentos em lotes de 100, com ordenação estável. O total de vendas pagas inclui somente status paid; não equivale a recebimentos do mês. Despesas consulta todas as páginas, destaca vencidas e permite buscar e filtrar situação. Operações exigem contexto vigente, confirmação de pagamento e bloqueio de submissão simultânea na tela; RPCs existentes continuam responsáveis pela atomicidade.

Relatórios filtra todas as fontes diretamente vinculadas à unidade. Comissões por unidade usam a filial da parcela de origem (inclusive para pagas); lançamentos legados sem vínculo ficam excluídos do recorte específico. Todas as unidades respeita o RLS. A exportação CSV do Financeiro (movimentos), Vendas (registros) e Relatórios (indicadores) corresponde ao mês e unidade consultados, não à pesquisa textual local. Células textuais potencialmente interpretadas como fórmulas são neutralizadas. Os arquivos são gerados localmente pelo navegador; não há envio externo.

Validação: consulta somente leitura confirmou colunas necessárias em produção. Testes simulados cobrem paginação, centavos, períodos, exportação e escopo de relatórios. Pendências: homologação visual autenticada, conferência financeira contra dados sintéticos reais de QA, consistência sob alterações concorrentes entre páginas, fuso da organização (atualmente fuso local do navegador), custo/lucro contábil, impressão/PDF de relatórios e publicação. Não foram alterados registros ou schema financeiro de produção.
