# Etapa 13 — Segurança, Supabase e reconciliação de Categorias

Revisão de 06/12/2026. Evidência de consulta ao schema e testes de banco; não representa certificação integral de segurança.

## Migração de Categorias liberada

Origem: `supabase/migrations/20261120074000_catalog_categories.sql`, blob Git `c67c77fc050a0d6b9d6aabaef70237b62e0e0566`. O conteúdo original foi aplicado pelo MCP, retirando somente BEGIN/COMMIT externos para a transação gerenciada pelo aplicador.

| Ambiente | Migration registrada remotamente | Resultado |
|---|---|---|
| QA | 20261206204659_release_catalog_categories | Aplicada |
| Produção | 20261206204743_release_catalog_categories | Aplicada |

O arquivo original permanece versionado. Não reaplicar por diferença de timestamp nem executar repair indiscriminadamente. A migração cria public.catalog_categories e índices, habilita RLS, migra valores textuais do catálogo e expõe dois RPCs SECURITY INVOKER com funções privadas de escrita que conferem auth.uid() e papel owner/admin. Não altera serviços/produtos existentes nesta implantação.

Verificação posterior: produção tem 13 categorias, QA tem 1; nenhum registro legado válido sem correspondência; anon não tem SELECT nem EXECUTE nesses dois RPCs; authenticated tem SELECT e EXECUTE; não há política de escrita direta. QA: teste transacional sob papel authenticated com claims de membros de QA verificou criação, edição, inativação, leitura de categoria própria, negação de leitura e escrita em organização isolada e negação de escrita a membro não administrador. ROLLBACK explícito removeu todos os dados temporários. Produção: somente verificações de estrutura e contagem após aplicação; sem testes de escrita em contas reais.

## Comparação pós-migração

| Indicador | Produção | QA |
|---|---:|---:|
| Migrações registradas | 111 | 169 |
| Tabelas públicas | 56 | 56 |
| Tabelas públicas sem RLS | 0 | 0 |
| Políticas públicas | 169 | 169 |
| Colunas públicas (nome, tipo, nulabilidade) | 618 | 620 |
| Funções públicas (assinaturas) | 105 | 132 |
| SECURITY DEFINER público executável por authenticated | 0 | 0 |
| SECURITY DEFINER público executável por anon | 0 | 0 |

Nomes de tabelas e impressões digitais das políticas (papéis, comando, permissividade, USING e WITH CHECK) coincidem. Isso não garante equivalência de funções auxiliares, privilégios, constraints, gatilhos ou comportamento. QA possui duas colunas adicionais de customer_notifications (coupon_id, reminder_starts_at), 28 assinaturas públicas adicionais e produção tem uma assinatura exclusiva (rls_auto_enable). Não promover o conjunto QA indiscriminadamente: há recursos de cliente/profissional em desenvolvimento.

Produção: consultas de integridade não encontraram vínculo entre organizações diferentes nos joins appointments/branches, service_order_payments/branches, cash_movements/branches e branch_memberships/branches. Não há views no schema público nem tabelas públicas com RLS sem política. A inspeção é pontual e não prova ausência de todos os defeitos.

## Advisor e critérios pendentes

Advisor de segurança antes/depois da liberação: zero ERROR, um WARN de proteção de senhas vazadas e um INFO de RLS sem política. Não abrir acesso a tabelas privadas para remover INFO. Revisar detalhes no dashboard e habilitar proteção de senhas vazadas conforme disponibilidade do plano: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection . Referência INFO: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy .

Ainda necessário antes de marcar SEG-01/SEG-02/DB-01 concluídos: inventário completo de migrações Git/remotas com mapeamento por conteúdo; comparação de definições de funções, grants, constraints e triggers; testes negativos por papel e filial em Agenda, Comanda, Caixa, Comissões, Relatórios, Equipe e APIs cliente/profissional; concorrência, idempotência, cancelamentos e reversões financeiras em QA; validação de autenticação, PIN, recuperação e revogação de sessão; revisão de credenciais e backups; homologação autenticada e publicação. Não foi feita alteração de Auth, políticas financeiras ou registros operacionais reais nesta etapa.

CI anterior (etapa 12, commit 1d6c622130efc152718fba8f3cfd9416db6ab490): Agenda tests e App validation passaram; Professional QA package cancelado.
