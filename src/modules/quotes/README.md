# Módulo Orçamentos

Implementação atual: `src/pages/quotes.js`.

Responsabilidades: proposta comercial, itens, regras de desconto, validade, aprovação/recusa e agendamento agrupado de serviços. Componentes puros do construtor/lista estão em `components/quote-components.js`; documento imprimível e agendamento estão em `services/quote-workflows.js`; criação e configuração de desconto são RPCs transacionais.

Dados: `quotes`, `quote_items`, `quote_settings`, `quote_discount_services`, `appointment_groups`, `appointments`.

Regras: escopo por organização; tokens públicos são armazenados como hash; GET de resposta pública não altera estado; criação e agendamento devem preservar atomicidade e validade. Orçamento não movimenta estoque, Caixa ou comissão antes da execução do atendimento.

## Revisão 24/11/2026 — requisitos e aceite

- Cadastro rápido de cliente (nome/WhatsApp), múltiplos serviços e produtos, profissionais sugeridos/definidos, descontos percentuais/fixos conforme limites e validade. Cobertura de produtos e cadastro rápido deve ser verificada; não presumir implementação.
- RPCs create_quote_with_items, save_quote_discount_settings e create_quote_appointment_group garantem os contratos de transação; orçamento aceito gera horários por serviço/profissional, com conflito validado.
- PDF via impressão do navegador, dados comerciais e logo quando disponível; WhatsApp abre mensagem, anexo manual. Link de resposta deve usar token seguro armazenado como hash.
- Testes via npm run: test:quotes, test:quote-rules, test:tenant, test:agenda. Homologar orçamento com dois profissionais, desconto, aceite, PDF e agendamento sem duplicação.

Ver [README mestre](../../../README.md). Aplicar CSS global, modais/listas padronizados, máscaras, comentários JSDoc e erros pt-BR. Os testes não foram executados nesta revisão documental.

A busca de cliente usa o autocomplete compartilhado com os contatos já carregados para a organização e a unidade ativa. A busca aceita nome sem acentos e sequência de dígitos do WhatsApp. A proposta envia o identificador do cliente selecionado, e alterar o texto invalida a seleção. O botão de cadastro rápido fica disponível junto à pesquisa. Validade e observações são preservadas quando o construtor é redesenhado ao editar itens.

A inclusão de itens usa a busca compartilhada para serviços e profissionais. As sugestões de serviço exibem nome, preço e duração. A busca de profissionais fica disponível após selecionar o serviço e apresenta somente os habilitados para ele no catálogo carregado. Trocar o serviço limpa o responsável. O campo em branco permite definir o profissional depois, e texto digitado sem seleção não é aceito como vínculo.

## Etapa 10 — Orçamentos, Cupons e Estoque
A criação de orçamento bloqueia operações concorrentes na mesma tela, valida validade e confirmação do identificador, e o cadastro rápido verifica telefone duplicado no catálogo carregado. A consulta de detalhes respeita a unidade ativa. Impressão A4 inclui observações e data de emissão, fecha a janela em caso de falha e não emite link de resposta para proposta vencida. O link público de resposta continua sendo renovado a cada impressão de proposta pendente válida (links antigos deixam de funcionar); WhatsApp abre a conversa e o anexo permanece manual. Agendamento agrupado exige itens de serviço e confirmação da quantidade retornada pelo RPC.

Cupons: busca por código/campanha, situação comercial (programado, disponível, expirado, limite atingido ou inativo), validação de limites e precisão, proteção de contexto e preservação de vínculos legados na edição. Divulgação permanece restrita ao build QA. A situação é uma prévia baseada em resgates lidos e relógio local; o servidor decide a elegibilidade real.

Estoque: modal de movimentações por produto (entrada, saída e ajuste para saldo contado), motivo obrigatório, quantidade com até três casas decimais, prévia e confirmação do saldo retornado, últimas 50 movimentações e alerta de mínimo/zerado. Usa o RPC existente adjust_product_stock; só proprietário/admin pode operar na interface, RLS/RPC mantêm autoridade final. A consulta somente leitura confirmou os RPCs de orçamento, cupom e estoque em produção. Nenhuma movimentação real foi executada.

Pendências: cobertura integral de catálogo de orçamentos (a consulta atual tem limites), produtos em orçamento, logo no PDF, entrega/aceite público e impressão em navegador real, concorrência de estoque e recuperação após resposta ambígua, cupons com resgates simultâneos e notificações, além de homologação visual e publicação. Não confundir confirmação de schema com teste transacional autenticado.
