# CSS do painel

## Entradas
- `styles.css`: entrada de estilos do painel administrativo.
- `src/styles/design-system.css`: agregador de tokens e componentes compartilhados; precede as camadas específicas do painel.
- `professional/styles.css`: entrada visual do App Profissional; reutiliza os tokens do design system.

## Camadas globais
`design-system.css` importa em ordem: tokens, layout, navegação, componentes, dados, acessibilidade, ajustes transversais e modais.

## Camadas legadas em migração
- `components.css` agrega `components-base.css`, `components-team.css` e `components-charts.css`.
- `shell.css` agrega `shell-base.css` e `shell-collapse.css`.
- `agenda.css`, `quotes.css`, `drawer.css`, `lists.css`, `settings.css` e `responsive.css` mantêm composição específica até a migração para tokens compartilhados.

## Regra
Novos componentes devem usar os tokens e classes globais. Não criar um segundo sistema visual por módulo. CSS específico só deve conter a composição necessária daquela funcionalidade.

## Acabamento administrativo — Etapa 01
`styles.css` carrega `design-global-unification.css` e `design-admin-appearance.css` antes da camada final de controles. A segunda folha mantém a paleta semântica e consolida a tipografia, superfícies neutras, separadores e espaçamento do painel a partir dos tokens oficiais. Não importá-la nas entradas cliente ou profissional. Os estados da Agenda e os componentes especializados mantêm seus contratos próprios.

O teste `npm run test:design-system` verifica a presença da camada no painel, sua ausência nas demais entradas e o uso dos tokens. `npm run audit:css` verifica o grafo de imports. Ainda é obrigatória a conferência visual em navegador, nos temas claro e escuro, em desktop e celular; o teste estático não certifica a aparência de todas as telas.

## Componentes administrativos — Etapa 02
A camada `design-panel-controls.css` é exclusiva do painel e antecede o acabamento de páginas e diálogos. Ela usa os tokens existentes para altura mínima de 44 px, espaçamento de 10 px nas ações, raio de 9 px, foco visível, estado desabilitado e cores de ações destrutivas. Os botões de edição e exclusão identificados pelos atributos de ação recebem máscaras SVG decorativas, sem substituir seus rótulos. O shell usa SVG com `currentColor` e mantém os atributos de ação e nomes acessíveis. Os ícones oficiais de navegação permanecem.

Não aplicar essas regras aos outros aplicativos nem usar CSS para conceder permissões. Para aceitar a etapa, verificar `npm run test:design-system`, `npm run audit:css`, build e a navegação real em desktop/celular nos dois temas, incluindo menu recolhido, menu móvel e grupos de ações.

## Páginas, modais e drawers — Etapa 03
`design-panel-workspaces.css` é a última camada do painel. Corrige superfícies vazias nos dois temas, controles da vitrine e do acesso profissional, rolagem interna dos diálogos e drawers, áreas de toque e rodapés com área segura. Preserva diálogos fechados, regras de visibilidade, eventos, calendários e tabelas com rolagem própria.

Revisão estática realizada nas 20 entradas administrativas: Dashboard, Agenda (incluindo o adaptador e a página real), Clientes, Profissionais, Serviços, Produtos e estoque, Categorias, Orçamentos, Cupons, Vendas, Comanda, Caixa, Financeiro, Despesas, Comissões, Relatórios, Unidades, Equipe e permissões, Recuperar e Configurações. As correções são transversais; isso não certifica a renderização de cada página.

Critério de aceite visual: verificar cada rota em 360, 390, 768 e 1280 px, nos temas claro e escuro, com dados, carregamento, erro e estado vazio quando aplicável. Abrir os diálogos existentes, testar rolagem, fechamento, campos longos, navegação por teclado e rodapés, sem gravar dados reais. Executar o build, a auditoria de imports e o contrato de design. A revisão autenticada em navegador e a publicação continuam pendentes até haver evidência específica.

## Pesquisa, máscaras e feedback — Etapa 04
Agenda pesquisa clientes por nome ou sequência de telefone, mostra telefone e serviço com duração e preço e limpa o telefone anterior ao alterar a seleção. Comanda exibe preço, duração e estoque nas sugestões; Comissões preserva a digitação e aplica filtro somente após selecionar uma opção, mantendo o botão Todos para limpeza. Orçamento já utiliza busca por cliente, serviço e profissional. O autocomplete compartilhado diferencia carregamento, ausência de resultados e erro, mantendo os contratos de seleção e descarte.

As máscaras declaradas continuam válidas; pesquisas mistas não são formatadas automaticamente por nome de campo. Avisos do painel distinguem erros e sucessos explícitos; mensagens existentes sem classificação permanecem informativas. O erro de conflito de disponibilidade recebe tradução em pt-BR. Os testes de máscaras, erros e contrato visual foram ampliados. Ainda é necessária a validação autenticada de formulários e pesquisa em todas as rotas, incluindo o escopo por unidade, colagem e navegação no teclado; máscaras não substituem validação no servidor. Utilitários compartilhados também requerem regressão dos aplicativos.

## Autenticação administrativa — Etapa 05
Login mantém a sessão persistente existente e valida a organização por vínculo ativo. A seleção explícita de organização inválida é rejeitada inclusive para usuários com somente um vínculo. A troca de conta está disponível também na seleção de salão. Os rótulos de papel são traduzidos, sem alterar autorização real. Formulários bloqueiam envios repetidos, preservam dados não secretos em falhas e descartam respostas de telas substituídas. Recuperação invalida consultas antigas da própria conta, bloqueia a montagem do painel durante a definição de senha e exige encerramento local da sessão para cancelar ou concluir.

A consulta somente leitura ao projeto de produção confirmou o gatilho `on_auth_user_created_salao` e a função `private.bootstrap_new_user()`, que cria organização, perfil, vínculo de proprietário e Unidade Matriz para o fluxo normal de cadastro. Não foi alterado o banco nem criado usuário de teste. O redirecionamento legado pela página inicial foi preservado para não modificar URLs autorizadas de Auth. Validar no ambiente QA a entrega e abertura dos e-mails de confirmação e recuperação, links expirados, cadastro completo, matriz, persistência após atualização, troca de organização/conta e isolamento de sessões. Os testes estáticos e unitários não substituem esse aceite.

## Dashboard — Etapa 06
A página usa `src/modules/dashboard/dashboard.service.js` para contagens exatas e uma prévia de até seis próximos agendamentos com data e hora. Os cadastros disponíveis incluem os compartilhados; a agenda e o caixa usam a unidade selecionada. A ausência de unidade não vira uma consulta global. As leituras verificam a identidade, rota, papel e unidade antes de atualizar o DOM.

Os indicadores financeiros, visíveis a proprietário, administrador, gerente e financeiro, somam recebimentos de comandas menos estornos, na data do movimento de caixa, em centavos e com paginação. Não são faturamento contábil total e excluem suprimentos, despesas e demais categorias. O período diário/mensal e o gráfico de sete dias usam o fuso local do navegador, como o Financeiro atual. As comissões pendentes/aprovadas incluem débitos e, em unidade específica, são associadas à filial do recebimento original; registros legados sem esse vínculo ficam fora do total da unidade. Todas as unidades mostra o conjunto autorizado pelo RLS. Falhas financeiras não substituem dados por zero. A consulta somente leitura ao banco confirmou colunas, categorias e políticas; nenhuma mudança de schema foi aplicada. Executar `npm run test:dashboard` e validar em navegador autenticado e com conciliação de caixa antes da publicação.

## Agenda administrativa — Etapa 07
Busca e filtros preservam o cursor e separam os cartões visíveis da ocupação real da grade diária e semanal. A visão mensal recarrega o dia selecionado, exclui cancelados/faltas por padrão e permite consultá-los por filtro. A unidade do formulário é independente da unidade global; as buscas incluem registros compartilhados elegíveis. Consultas de profissionais e bloqueios usam paginação. Bloqueios novos exigem unidade específica. A origem do agendamento é preservada durante edição; o drawer mostra criador, criação e última alteração. Ações usam status persistido e atualizações concorrentes são rejeitadas pela combinação de status e updated_at; abertura da comanda continua usando as RPCs existentes. Após gravações confirmadas o drawer fecha e descarta buscas pendentes. Os cartões recebem classes de status e rótulos textuais.

A consulta somente leitura em produção confirmou os gatilhos de conflito, expediente, vínculo profissional-serviço, sincronização da comanda, auditoria e notificações. Não foram alteradas políticas, gatilhos ou dados reais. A grade ainda usa intervalos de 30 minutos e faixa de 08h a 20h; disponibilidade de expediente completo, bloqueio concorrente, múltiplos atendimentos curtos na mesma faixa, fuso da organização, histórico integral de auditoria, notificações e conclusão/estorno da comanda exigem homologação específica. Não confundir espaço livre da grade com disponibilidade confirmada pelo servidor. Testar em QA os fluxos completos com diferentes perfis, filiais e temas antes da publicação.
