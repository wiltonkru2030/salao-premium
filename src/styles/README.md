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
A última camada de `styles.css` é `design-panel-controls.css`, exclusiva do painel. Ela usa os tokens existentes para altura mínima de 44 px, espaçamento de 10 px nas ações, raio de 9 px, foco visível, estado desabilitado e cores de ações destrutivas. Os botões de edição e exclusão identificados pelos atributos de ação recebem máscaras SVG decorativas, sem substituir seus rótulos. O shell usa SVG com `currentColor` e mantém os atributos de ação e nomes acessíveis. Os ícones oficiais de navegação permanecem.

Não aplicar essas regras aos outros aplicativos nem usar CSS para conceder permissões. Para aceitar a etapa, verificar `npm run test:design-system`, `npm run audit:css`, build e a navegação real em desktop/celular nos dois temas, incluindo menu recolhido, menu móvel e grupos de ações.
