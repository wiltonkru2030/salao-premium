# Auditoria de segurança e publicação — 30/11/2026
## Evidência de catálogos, antes da migration de grants
- QA: 55 tabelas públicas, todas com RLS. Produção: 54 tabelas públicas, todas com RLS.
- Ambos: nenhuma tabela privada sem RLS ou com grant direto a anon/authenticated para leitura/escrita; nenhuma view pública com leitura cliente sem security_invoker; nenhuma função public SECURITY DEFINER executável por anon/authenticated.
- 35 tabelas em cada ambiente com grants legados ao anon; nenhuma política destinada a anon/PUBLIC. Não equivale a vazamento de registros. QA agora remove grants diretos redundantes, testando as 4 RPCs públicas e acesso do proprietário. Produção permanece intacta.
- QA: 17 políticas RESTRICTIVE de filial. Produção: zero. Não presumir equivalência de segurança com base no catálogo ou ausência de ERROR do advisor.
- Advisor: QA 15 INFO (tabelas privadas sem política, bloqueio intencional); produção 5 INFO. Ambos WARN proteção de senhas vazadas desativada. Não alterar Auth sem confirmar disponibilidade/custo; não afirmar proteção completa.
- Histórico de migrations antes da nova: QA 151, produção 105. Comparar por nome normalizado (replay_ + timestamp, equivalências UUID underscore/hífen) e por definição final de objetos, não aplicar diferença numérica bruta. Produção tem ondas consolidadas próprias de ações/notificações profissionais. Excluir experimentos de cron revertidos do plano.
- CI do commit 18a0986: Agenda 46535750889, App validation 46535750878, QA package 46535750864, Chromium 46535750961 — sucesso. Não equivale a testes autenticados de produção ou recebimento de push em aparelho.
## Portões de publicação
1. Reconciliar estrutura/políticas/RPCs finais e dependências em ordem, ensaiar em ambiente descartável. Não aplicar todas as migrations QA automaticamente.
2. Validar isolamento de gerente/recepção em filiais, autenticação profissional, sessão revogada, acesso do cliente e contratos financeiros.
3. Concorrência real: executor tests/integration/qa-concurrency.mjs requer DSN QA seguro; sobreposição de transações ainda não comprovada. Não expor segredos no GitHub.
4. Backup e restauração ensaiados, plano de rollback, verificação de dados reais somente leitura. Nenhum backup/restauração confirmado nesta auditoria.
5. Push cliente: configuração web/VAPID e teste físico; profissional: teste físico. Documentos legais e operador de privacidade; PIN nativo; validação de Google/passkey.
6. Publicar ondas coerentes e gates explícitos. Produção sem mudança nesta etapa.
## Evidência reproduzível
docs/sql/anonymous-grants-qa.sql: teste rollback da vitrine, catálogo, horários, acesso direto negado e leitura do proprietário. Executado antes e depois da instalação da migration.
