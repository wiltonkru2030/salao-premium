# Etapa 14 — Integração Painel, Profissional e Cliente

07/12/2026. Evidências de banco, código e CI; não equivale a homologação integral ou publicação web.

## Agenda e notificações

Produção possui gatilhos de origem/criador, validação de conflito/expediente, vínculo de serviço, sincronização de comanda, notificação da cliente e do profissional; repasse tem gatilho de notificação profissional. Os hashes de get_customer_available_slots, prevent_appointment_overlap, sync_appointment_comanda_status e dos dois gatilhos de notificação coincidem em QA e produção antes da release.

A migração versionada `supabase/migrations/20261130211514_customer_individual_appointment_changes_qa.sql` (blob 80d7c3e4ce70d023f68013cffb2db4c66fe06528) foi aplicada em produção como `20261207040956_release_customer_individual_appointment_changes` após teste positivo em QA. RPCs public.get_my_customer_appointment_change_options, public.get_my_customer_reschedule_slots e public.change_my_customer_appointment agora existem, são SECURITY INVOKER, concedidos a authenticated e negados a anon. Funções privadas verificam identidade/vínculo ativo, atendimento futuro individual sem comanda, versão do horário e disponibilidade. Não ativam alterações de grupos nem cancelamento de atendimentos com comanda.

Ensaio QA: transação com salão, unidade, profissional, serviço, expediente, vitrine publicada, cliente vinculada e outra conta sintéticos. Sob authenticated, cliente confirmou atendimento, consultou vaga, reagendou, recebeu rejeição de cancelamento com versão antiga e cancelou na versão correta; central interna da cliente recebeu aviso. Conta alheia não obteve opções nem conseguiu cancelar. Profissional consultou o mesmo atendimento cancelado com horário atualizado e aviso interno de cancelamento. ROLLBACK removeu dados de teste. Não houve envio FCM real nem escrita de teste em produção.

## Sincronização de leitura

Flag independente VITE_VISIBLE_SYNC, habilitada no build de produção no workflow Firebase Hosting (não aciona deploy por si). Mantém VITE_QA_BUILD apenas para recursos experimentais. Consulta periódica a cada 30s com página visível, sem edição/diálogo, sem operação pendente, online e contexto válido; verificação a cada 5s. Invalidar resposta ao ocultar, reconectar, desmontar ou interagir. Painel: Agenda, Caixa, Financeiro, lista de Comandas, Comissões. Profissional: Agenda, Comandas, Comissões. Cliente: histórico de Agendamentos e próximo horário na Home; carteira permanece restrita ao QA. Falhas de atualização preservam último conteúdo e exibem aviso; não é WebSocket nem garantia de latência em segundo plano.

## Push, autenticação e próximos portões

Lista de Edge Functions de produção observada: respond-to-quote, manage-professional-access, professional-cpf-login, dispatch-professional-push (ACTIVE). A lista não mostrou dispatcher da cliente, complete-professional-password ou customer-pin-access; não inferir que cadastro/login/PIN/recuperação ou troca de senha gerenciada estejam liberados. Há contratos de notificação interna e fila profissional no banco; entrega FCM e abertura por deep link em dispositivo autenticado não foram verificadas. Não habilitar VITE_QA_BUILD globalmente. Validar credenciais e configuração do Firebase/Edge Functions sem expor segredos. Separar testes de central interna de recebimento push com app fechado.

Advisor de segurança: WARN proteção de senhas vazadas, INFO RLS sem política; nenhum ERROR reportado. Continuam pendentes reconciliação de migrações, autenticação real, grupo de serviços, notificações de cupons, pagamentos/estornos/repasse entre três portais e smoke autenticado. Não executar db push indiscriminadamente.

CI da etapa 13: Agenda tests e App validation passaram. Commit c3b9bfd2e61a7ad45b8fa7f32ce9b6c3d1a0bc9e: Agenda tests, App validation e Professional visual browser passaram; pacote QA estava em andamento na consulta. Alterações de código da etapa 14 ainda exigem deploy e smoke em produção.
