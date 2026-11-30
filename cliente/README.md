# Área da Cliente — SALÃO PREMIUM

> Revisão documental: 24/11/2026. Evidências do código e inventário de 20/11; não houve nova consulta ao banco ou execução de testes nesta revisão. Consulte o README mestre.

Aplicativo independente servido em /cliente/, separado da autenticação administrativa e profissional.

## Estrutura modular
- services/: autenticação, API, perfil, GPS, diretório público, catálogo, disponibilidade, reservas, histórico, cupons, favoritos, notificações e configurações.
- ui/: telas de login, início, busca pública, detalhe do salão, agendamentos, perfil, vínculos e navegação.
- styles/: tema, reset, layout, componentes, páginas e responsividade.
- app.js: composição da aplicação e ciclo de sessão.

## Implementado no código
- Autenticação global encapsulada em services/authService.js: Google e Passkey.
- API HTTP padronizada com timeout e erros em português.
- Perfil global idempotente por auth.uid(), com edição de nome e celular.
- Máscara de telefone brasileiro e normalização E.164; telefone não é marcado como verificado.
- Preferências locais não sensíveis e limpeza restrita de cache.
- Leitura de localização sob ação explícita da cliente; coordenadas são usadas apenas na busca solicitada.
- Solicitações de associação de cadastros legados com confirmação da própria cliente.
- Busca pública de salões por nome, cidade/UF ou coordenadas; resultados exibem apenas unidades publicadas.
- Detalhe de salão com catálogo de serviços e profissionais ativos.
- Consulta de disponibilidade, criação de HOLD, confirmação e cancelamento temporário integrados aos serviços Supabase.
- Histórico de agendamentos com paginação e estados de carregamento/vazio/erro.
- Formulário administrativo de vitrine pública em Configurações, condicionado à existência das tabelas/RPCs de publicação.
- Favoritos por identidade global, com tela própria e remoção; a lista mostra somente unidades publicadas.
- Central de notificações internas com leitura individual e em lote; o contrato de backend prevê eventos quando agendamentos são criados, confirmados, cancelados, concluídos ou remarcados.
- Sincronização remota de preferências (tema, lembretes, promoções e região), mantendo fallback local quando a RPC estiver indisponível.
- Validação de cupons por salão/filial/serviço, prévia de desconto e reserva do uso na mesma transação do HOLD; o backend recalcula o desconto antes de confirmar o preço final.

## Banco e segurança
- As migrations customer_global_identity, customer_identity_link_hardening e customer_appointment_holds constam no histórico do Supabase.
- RLS do perfil global limita leitura/alteração à identidade autenticada.
- Membership e mapeamento entre identidade e cadastro legado não podem ser gravados diretamente pela cliente.
- A confirmação de vínculo e de reserva ocorre por RPC autenticada e transacional.
- O diretório público usa tabelas separadas, RLS owner/admin e RPCs com lista explícita de campos públicos.
- Publicação é opt-in por organização e unidade; não há SELECT anônimo nas tabelas operacionais.
- Não confiar em identificadores de usuário/cliente enviados pelo navegador.
- Não expor service_role no código público.
- PIN de quatro dígitos não é autenticação autônoma nem substitui Google/Passkey.

## Evolução do banco e recursos adicionais

O [inventário de 20/11/2026](../docs/migrations/remote-history-2026-11-20.json) registra 97 versões, incluindo identidade global, HOLD e disponibilidade (20261120041015–20261120041928), diretório público (20261120064407), cupons transacionais (20261120065524 e 20261120163441), histórico (20261120163051), favoritos/preferências (20261120163536), notificações privadas (20261120164053) e fidelidade (20261120213452). Os antigos drafts em docs/sql são referências, não instruções para reaplicação.

- `services/appointmentChangesService.js`: consulta permissões, horários e cancelamento/remarcação, com verificação do início original para detectar concorrência. Verificar RPCs no ambiente.
- `services/loyaltyService.js` e `ui/loyaltyView.js`: indicadores de atendimentos concluídos, comandas pagas e total pago por salão. Não confundir com programa de pontos ou resgates.
- PIN local de quatro dígitos permanece requisito de desbloqueio após Google/Passkey; não enviar ao servidor nem utilizar como login independente. Sem OTP pago por SMS/WhatsApp.
- Sessão isolada do painel e profissional, descarte de respostas antigas, GPS apenas por ação explícita, nenhuma fusão automática por telefone.

## Homologação obrigatória

- Configurar OAuth, redirects, domínio HTTPS e Passkey; testar login, recuperação e troca de conta em dispositivos reais.
- Validar publicação e link por filial, pesquisa/GPS, catálogo, HOLD concorrente, cupom, histórico, cancelamento/remarcação, favoritos, notificações e fidelidade.
- Seleção de múltiplos serviços em uma única reserva e PIN local ainda exigem implementação/validação.
- Validar interface acessível, CSS global, máscaras, loading discreto e mensagens pt-BR.
- Executar test:customer-auth, test:customer-account, test:customer-profile, test:customer-services, test:customer-appointment-changes, test:customer-loyalty e test:sql-customer-applied-migrations via npm run. Executar test:customer-rls somente em QA autorizado com duas identidades e dois tenants.
- Não simular sucesso nem usar dados fictícios. A existência das migrations e testes não comprova a operação real.

Ver [README mestre](../README.md) e [identidade global](../docs/CLIENTE-IDENTIDADE-MARCA.md).

## Revisão de autenticação — 29/11/2026
A restauração de sessão distingue erro transitório de sessão inválida; falha de rede mostra tentativa novamente sem revogar a sessão. Respostas de contas anteriores permanecem descartadas. Login Google usa PKCE, mensagens de retorno OAuth são controladas e a opção de recuperação orienta utilizar a mesma conta Google. Passkey verifica ambiente HTTPS e suporte WebAuthn; cadastro exige usuário confirmado no servidor. Não houve alteração nas contas nem configuração de provedores. A homologação física de Google/Passkey continua pendente, assim como PIN nativo e push da cliente.

## Segurança do aparelho — 29/11/2026
O repositório atual é web, sem módulo Android/iOS nem armazenamento seguro nativo. Em Perfil → Segurança da conta, a cliente pode cadastrar Passkey e bloquear o acesso encerrando a sessão exclusiva da Área da Cliente. O retorno exige autenticação Google ou Passkey; o PIN do aparelho pode ser oferecido pelo sistema durante WebAuthn, sem ser recebido pelo aplicativo. Não se trata do PIN próprio de quatro dígitos. Este continua pendente de arquitetura nativa, armazenamento seguro, proteção de tentativas, recuperação por autenticação forte e teste em aparelhos. Não guardar PIN, hash de quatro dígitos ou token de desbloqueio em localStorage. O bloqueio tenta liberar o HOLD; se falhar, permanece a expiração no banco. Falha de logout é exibida, sem prometer bloqueio realizado. Testes unitários verificam sucesso, falha e troca de conta.

## Push cliente — primeira onda (29/11/2026)
Fila exclusiva em QA, vinculada à sessão Auth, sem acesso direto por usuários. Teste transacional confirmou cancelamento por RPC profissional, destinatário correto, bloqueio de apropriação do token, lease sem duplicidade e remoção da inscrição quando a sessão é excluída. O código do cliente possui worker próprio, consentimento explícito, controles na central e navegação pelo ID de aviso autorizado. Os assets de marca são compartilhados apenas visualmente. A inscrição FCM exige appId Web diferente do profissional dentro do mesmo projeto Firebase; configurar variáveis públicas CUSTOMER_FIREBASE_CONFIG e CUSTOMER_FIREBASE_VAPID_KEY no GitHub. Sem essas variáveis, não exibir opção de ativação. A fila ainda não é despachada externamente; dispatcher e cron cliente, lembretes, cupons, contador e testes reais permanecem pendentes. Não promover a migration em produção sem validar toda a integração. Nenhum cadastro real foi alterado.

## Segunda onda de push — 29/11/2026
Dispatcher QA compartilha OAuth FCM já existente, mas reserva, revalida e confirma a fila da cliente separadamente. O cron existente de 30 segundos detecta ambas as filas. Produção permanece inalterada. A configuração pública de um novo app Web Firebase ainda é necessária; sem ela não há inscrição ou entrega física. Lembretes, cupons e contador global continuam pendentes.

## Terceira onda de notificações — 29/11/2026
QA: lembrete interno uma hora antes do atendimento (janela até 60 min, cron 30 s, apenas vínculo ativo e preferência habilitada), deduplicado por identidade/atendimento/início. O push revalida status, horário e preferência imediatamente antes do envio. Teste transacional: lembrete único, preferência desligada e cancelamento aprovados. O sino SVG usa contagem exata RLS, atualizada em página visível a cada 30 s sem remontar formulários. Preferências persistidas por RPC; cupons e promoções permitem configurar preferência, mas o disparo continua pendente. Novo app Web Firebase ainda não configurado; entrega física e produção não aprovadas. Nenhum cadastro real foi alterado.

## Quarta onda de notificações — 29/11/2026
QA: divulgação manual de cupom por proprietário/admin, até 200 novas destinatárias por ação. Exige vínculo ativo, catálogo público, consentimento explícito em Promoções e Cupons não desativado, validade e saldo de usos. Não divulga campanhas antigas automaticamente, não reserva descontos; deduplicação por identidade/cupom e revalidação antes do push e ao abrir o detalhe. Cliente vê código, validade e condições na central. Teste transacional confirmou destinatário opt-in, bloqueio de conta alheia, deduplicação e inativação. Botão administrativo condicionado a VITE_QA_BUILD. Promoções desta onda são campanhas de cupom, não anúncios independentes. Firebase Web exclusivo e produção continuam pendentes.

## Página inicial — 30/11/2026
Saudação por horário do aparelho e primeiro nome, data em português, região explícita (GPS somente após ação), pesquisa pública com debounce de 300 ms e descarte imediato de resultados antigos. Atualização do diretório e resumos sem remontar o campo de pesquisa. Próximo agendamento por RPC autenticada, favoritos existentes e avisos de cupons recentes, com revalidação ao abrir a oferta; não simula promoções disponíveis. Navegação SVG com Início, Agenda, Favoritos e Perfil. Estilos em home.css usam os tokens globais. Sem alteração no banco ou nos cadastros. Testes de componentes e consulta ainda dependem da execução CI.

Teste adicional da Home: fixture visual isolada com dados de teste, três larguras (320, 390 e 1440 px), dois temas, foco durante digitação, debounce, atalhos, navegação SVG e ausência de overflow. Não confundir fixture com teste de OAuth ou consulta real. A consulta do próximo horário possui teste do contrato PostgREST.

## Perfil público do salão — 30/11/2026
RPC get_public_salon_profile por slug/unidade, aplicada em QA, retorna somente perfil publicado, mídia HTTPS, endereço e telefone públicos e horários comerciais ativos. Teste rollback confirma isolamento de filial/tenant e bloqueio de marca despublicada. A vitrine apresenta capa, logo, descrição, profissionais deduplicados, contatos publicados, expediente, atalhos de agendamento e ofertas, sem alterar reserva/HOLD. Telefone público não implica WhatsApp; não gera wa.me sem campo confirmado. Cupons continuam restritos ao fluxo autorizado, sem divulgar códigos privados. Ambiente legado sem RPC mantém catálogo com aviso de informações adicionais indisponíveis. Produção ainda não promovida nesta etapa. Nenhum cadastro existente alterado.

## Agendamento múltiplo — primeira onda (30/11/2026)
QA: dois a cinco serviços distintos da mesma unidade e dia, horários individuais e profissionais do catálogo. Resumo de duração e valor (cupons por serviço), confirmação em uma RPC transacional que reutiliza HOLD/confirm existentes e vincula os atendimentos em appointment_groups. Não reserva enquanto monta a seleção. Revalida preço, duração, conflitos, cadastro e cupom; rollback completo se qualquer item falhar, idempotência por conta/request UUID. Teste SQL de rollback, sucesso, repetição e conflito de outra conta passou. UI restrita a VITE_QA_BUILD; resposta incerta mantém chave em memória para repetir mesma seleção. Após fechar/recarregar a página, consultar agenda antes de repetir (não persiste a seleção). Comanda agrupada, reagendamento/cancelamento do grupo inteiro, e concorrência HTTP real ainda precisam de homologação; cada serviço continua um atendimento próprio. Nenhuma alteração na produção ou em cadastros reais.

Teste adicional SQL aprovado: dois profissionais, serviços sequenciais, cupom de R$20, total R$100, rejeição de sobreposição e rollback também do resgate, confirmação repetida sem novo uso do cupom. Resposta incerta permite consultar agenda, retomar a seleção e sair da conta; não inicia outro agendamento enquanto a seleção está pendente na sessão. Após recarregar, a chave não é preservada: confira agenda antes de refazer.

## Recuperação de confirmação após recarregar — 30/11/2026
QA: apenas UUID opaco da solicitação por conta é persistido no navegador antes de enviar. Não armazena dados da seleção, preços ou cupons. Se houver marcador, a agenda oferece verificar confirmação ou encerrar a solicitação não confirmada. RPC usa o mesmo lock da confirmação: retorna resultado existente, ou encerra a chave ausente impedindo chegada tardia; nunca cancela atendimentos confirmados. Teste SQL rollback de isolamento, resultado existente e bloqueio tardio aprovado. Marcador depende do armazenamento local e não é sincronizado entre aparelhos; limpar dados do navegador exige conferir a agenda manualmente. Não implica proteção absoluta de confirmações independentes em abas/aparelhos diferentes. Produção e comanda agrupada permanecem pendentes.

## Histórico e detalhes — 30/11/2026
QA: RPC de histórico ampliada reutiliza a titularidade anterior, acrescenta origem, responsável registrado, identificador de grupo validado e fuso do salão. Teste SQL rollback confirmou dois serviços do grupo e ausência de dados para outra conta. A UI separa próximos, histórico e todos; filtros por salão, data local e status, agrupamento dos itens visíveis, detalhes de início/término/duração/criação/origem e aviso abre o registro exato independentemente dos filtros. Em produção legada, mantém RPC antiga sem inventar campos. Cancelamento/reagendamento têm interface existente, porém as RPCs de alteração ainda estão apenas em draft, não instaladas em QA; confirmação da cliente e alteração do grupo inteiro continuam pendentes. Nenhum registro real alterado.

### Ações individuais em homologação
Aplicada migration de confirmação, cancelamento e reagendamento para agendamento próprio, futuro, individual, sem comanda vinculada, de cliente ativo. Teste transacional antes da aplicação aprovado: confirmação, reagendamento, valor preservado, cancelamento, isolamento, rejeição de versão antiga e aviso de cancelamento. Política provisória de alteração antes do início sem taxa; reagendamento preserva serviço/profissional/preço. Grupos e atendimentos com comanda devem ser tratados pelo salão; não há operação coletiva nesta etapa. Produção ainda não promovida.

## Carteira de cupons e favoritos — 30/11/2026
QA: carteira de até 100 avisos e 100 usos recentes da própria identidade; somente ofertas notificadas e revalidadas mostram condições e código. Histórico de descontos registrados em reservas confirmadas, não pagamentos liquidados. RPC testada em rollback: titularidade, revalidação, histórico e inativação. Atalho Home/Perfil, detalhe revalida novamente; favoritos agrupados por organização, pesquisa local e remoção por salão. Somente unidades publicadas na lista de favoritos. Em ambiente sem RPC, carteira informa indisponibilidade. Nenhum cupom real divulgado, nenhum cadastro alterado; produção pendente.

## Configurações e privacidade — 30/11/2026
Perfil → Configurações separa dados pessoais, segurança, comunicação, vínculos, região e privacidade; o tema permanece na top bar. Limpar localização remove coordenadas em memória e região local; tenta remover a região sincronizada e informa falhas. Limpeza de cache é restrita ao prefixo da cliente, preserva sessão e confirmação pendente. Segurança informa apenas sessão local; não usa logout global, que pode afetar outros portais da mesma identidade. QA: solicitações de acesso/correção/exclusão com protocolo, listagem própria, idempotência por tipo aberto e RLS. Teste transacional aprovado; não exclui conta nem altera agendamento. Produção bloqueada até definir operador responsável, autenticação/revisão, canal de resposta e política de retenção. Termos e política oficiais ainda ausentes; não registrar aceite fictício. A tabela usa FK RESTRICT em auth.users, exigindo tratamento documentado das solicitações antes de excluir identidade. Ver docs/PRIVACIDADE-CLIENTE-QA.md.

## Revisão visual global — 30/11/2026
Contrato final client-ui-contract.css, restrito a #cliente-app e importado depois dos módulos, unifica campos input/select/textarea, superfície em ambos os temas, foco, alvos de toque, botões e espaçamento de ações. Agenda usa estados semânticos com texto, cupom usa botão padrão, perfil usa SVGs, cadastro separa saída. Sem alteração de regras de negócio ou banco. Nova matriz Chromium usa views reais e dados sintéticos, em 320/390/1440 px e dois temas, verificando overflow, temas dos controles, alvos de toque, cabeçalho, navegação e ausência de erros. Resultados dependem da CI; não é validação de OAuth, dados reais ou aparelhos físicos.

## Integração operacional — primeira onda (30/11/2026)
Teste transacional docs/sql/customer-group-operational-qa.sql executado em QA e revertido. Reserva de dois serviços com cupom (R$ 100 total), comanda conjunta aberta pelo proprietário, repetição sem duplicação, recebimentos parciais R$ 40 e R$ 60, Caixa R$ 100, comissão de 50% sobre recebido e histórico próprio com dois atendimentos e uma comanda quitada. Nenhum pagamento real. Atendimento agrupado pelo app profissional e tratamento individual de cupom nesse app ainda dependem de revisão; o fluxo de grupo testado é administrativo. Não promove banco ou flags em produção.

### Proteção da comanda conjunta
Migration QA serializa a abertura por grupo e impede nova comanda para grupo já vinculado, mistura de cliente/unidade, reutilização com recebimentos ou vínculo a outro atendimento. A entrada pública individual encaminha grupos à mesma regra. Somente equipe administrativa autorizada na unidade abre grupo; App Profissional mantém bloqueio de grupos. Teste integrado repetido após instalação, incluindo bloqueio de desvio por RPC individual e tentativa de comanda duplicada. Ainda faltam concorrência HTTP real, conclusão individual de serviços agrupados, ajuste de atendimento individual com cupom e promoção em produção. O fluxo atual da recepção inicia os serviços do grupo juntos; não equivale a registro individual de início e fim. Não houve movimentação real.

### Atendimento de serviços agrupados pelo profissional — QA
Novo fluxo individualizado de grupos originados na cliente, com comanda única e valor confirmado pelo HOLD, inclusive cupom. A última conclusão encaminha ao Caixa; pagamentos antecipados bloqueados no novo fluxo. Grupos legados abertos pela recepção continuam sob responsabilidade administrativa. A UI do grupo usa VITE_QA_BUILD e não abre a comanda compartilhada pelo cartão. Teste SQL transacional com dois serviços do mesmo profissional, desconto, bloqueio de pagamento antecipado e quitação aprovado. Testes específicos com profissionais distintos, cupom individual, concorrência HTTP, cancelamento de membro após início e publicação permanecem pendentes.

### Validação individual com cupom e devolução
Teste QA transacional: serviço de R$50 com cupom de R$20, atendimento individual iniciado e concluído pelo profissional, recebimentos R$10/R$20, comissão R$15 e devolução integral administrativa, saídas de R$30, comissão cancelada, histórico líquido zero e repetição rejeitada. Todos os dados fictícios revertidos. Devolução é registro financeiro interno; não executa transferência bancária.

### Cancelamento de membro pendente e estorno parcial — QA
Ao cancelar o último membro ainda não iniciado de um grupo com comanda do fluxo profissional, o banco reconcilia o grupo e encaminha a comanda dos serviços concluídos ao Caixa. Serviço já lançado não pode ser cancelado diretamente. Cancelamento da comanda com membro ativo é bloqueado; cancelamento financeiro também trava comissões na ordem do repasse. Teste rollback executado antes e depois da migration: cancelamento indevido rejeitado, membro pendente cancelado, total de R$30 preservado, pagamento parcial de R$10 estornado, comissão cancelada. Não restaura cupons consumidos; alterações coletivas pela cliente e cancelamento de serviço já iniciado exigem fluxo próprio. Concorrência HTTP real ainda não testada; conflitos de bloqueio podem exigir nova tentativa. Produção não modificada.

### Sincronização de leitura (QA)
Atualização de páginas visíveis a cada 30s (verificação de elegibilidade a cada 5s), somente após 8s sem interação e sem edição aberta. Cliente: agenda, próximo atendimento e relacionamento; profissional: agenda, lista de comandas e comissões; painel: calendário. Sem Realtime adicional, sem recarregar página, sem limpar dados em falha; aviso e recuo de consulta. Respostas descartadas se conta, unidade, página ou interação mudarem. Consulta de retorno à aba/rede respeita intervalo e edição. A cliente só renderiza páginas após verificação de identidade. Testes unitários de sincronização local adicionados. Financeiro administrativo e detalhe de comanda em edição ainda não sincronizados automaticamente. Teste real de concorrência existente exige DSN exclusivo QA e não foi executado nesta onda. Produção não promovida.

### Sincronização financeira do painel — QA
O mesmo agendador da Agenda agora consulta Caixa, Financeiro, lista de Comandas e Comissões, somente em página visível e ociosa. Leitura silenciosa preserva conteúdo e versão de operações, verifica geração e contexto antes de aplicar e não remonta HTML idêntico. Formulários alterados, botões de operação desabilitados e detalhe de comanda impedem atualização. Caixa mantém unidade escolhida; lista de Comandas respeita filial selecionada. Comissões continua com escopo organizacional/RLS existente; corrigida chave de contexto do controlador para incluir filial. Não muda preços, pagamentos, banco ou regras de repasse. Falha mantém dados anteriores com aviso. Produção pendente, testes automatizados iniciados.
