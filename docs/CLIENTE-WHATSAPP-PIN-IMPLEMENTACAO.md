# Contrato de autenticação cliente — WhatsApp e PIN

## Requisitos aprovados
WhatsApp + PIN de quatro dígitos como entrada principal; Google como alternativa. Cadastro com nome, WhatsApp, data de nascimento, PIN e confirmação. Sem OTP pago por WhatsApp. Mesma identidade global em web, Android e iOS.

## Limites identificados em QA
customer_profiles é indexado pela identidade Auth (auth_user_id); phone_e164 é contato e phone_verified_at registra verificação. Informar número ou nascimento não prova identidade. Não converter contato existente em credencial automaticamente, não modificar a política global de senhas do Supabase e não expor service role.

## Arquitetura proposta para homologação
- Primeiro vínculo: prova de identidade pelo Google ou ativação presencial assistida pelo salão, com código de uso único de alta entropia, expirável e vinculado ao cadastro correto. Não obrigar Google se ativação presencial estiver disponível. Não vincular históricos pelo número digitado.
- Após vínculo, WhatsApp e PIN desbloqueiam um aparelho autorizado. Credencial de dispositivo aleatória, revogável e independente do PIN. Armazenamento nativo seguro; no navegador exigir solução equivalente com proteção contra XSS e CSRF antes de liberar.
- Servidor valida PIN com proteção contra tentativas automatizadas por identidade, aparelho e origem, em operação atômica. Resposta de falha genérica, sem revelar existência de conta; jamais registrar PIN ou token em logs. Não usar PIN de quatro dígitos como senha Supabase direta.
- Sessão Auth legítima associada ao auth_user_id original, com tokens de curta duração, renovação e revogação conforme os contratos Auth homologados. Não fabricar JWT no frontend.
- Perda do aparelho ou PIN: revalidar identidade; revogar credencial anterior. Mudança de telefone não transfere identidade. Google permanece opção secundária.
- Nenhum vínculo de cliente, autenticação ou sessão de produção será modificado até implementar e testar o contrato em QA.

## Critérios de aceite
Cadastro novo e existente; zero inicial no PIN; erro de confirmação e data inválida; tentativas concorrentes, bloqueio e recuperação; credencial revogada; troca de aparelho; número reutilizado; acesso entre salões; sessão válida sem Google após ativação; ausência de segredos no bundle; fluxo nativo Android/iOS e navegador. Testar com identidades fictícias e remover registros de teste.

## Estado atual
Validação de formato adicionada em cliente/utils/customer-pin-fields.js, testes incluídos em test:customer-auth. Layout anterior contém campos desativados; não há login PIN funcional. A proposta de ativação presencial é uma decisão técnica provisória que requer validação de produto e implementação completa. Nenhuma alteração de banco ou deploy nesta etapa.

## Homologação incremental: orçamento e ativação
- Rascunhos versionados em docs/sql/customer-pin-attempt-budget.draft.sql e docs/sql/customer-pin-activation.draft.sql. Os testes .qa.sql são reproduzíveis em uma transação no QA.
- Ativação vinculada ao auth_user_id existente, ao dispositivo e à finalidade, com validade máxima de 10 minutos. Armazena digest, não código bruto. Consumo atômico, rejeição de repetição, expiração e revogação.
- Testes SQL com perfis fictícios no Supabase QA passaram; rollback confirmado. Os objetos não foram instalados permanentemente.
- Falta serviço autorizado de emissão após prova de identidade, cadastro novo, credencial de dispositivo, sessão Auth e recuperação completa. Nenhuma ação de emissão exposta publicamente. A operação de consumo deverá ocorrer na mesma transação da inscrição de dispositivo. Concorrência real em sessões independentes ainda não testada.

## Inscrição de dispositivo e interface de cadastro
- Rascunho customer-pin-device-enrollment.draft.sql: inscrição atômica para identidade comprovada; consumo e gravação em uma transação, rejeição de duplicidade, nenhuma sessão emitida. Teste .qa.sql aprovado em QA com rollback confirmado.
- customerPinInputs.js e customerEnrollmentView.js: quatro campos mascarados para PIN e confirmação, teclado numérico, avanço e colagem, retorno ao dígito anterior, leitura e validação sem persistência; nome, WhatsApp, nascimento. CSS global integrado.
- Componentes ainda não ligados ao roteamento do app e ao serviço de criação de identidade. Envio desabilitado por padrão. Faltam testes de navegador, criação Auth de conta nova, serviço de emissão de ativação, derivação segura do verificador, sessão legítima e recuperação. Não publicar como cadastro funcional.

## Estado de homologação atualizado
- O serviço experimental customer-pin-access está ativo somente no projeto QA, com migrações de gateway privado e reserva de provisionamento aplicadas em QA. O teste HTTP 46687437853 aprovou criação de uma nova identidade Auth, perfil, login PIN, recuperação por chave e revogação do aparelho antigo. O primeiro teste revelou criação indevida de organização pelo trigger Auth; a reserva de provisionamento corrigiu o caso. Os dois cadastros HTTP fictícios e a organização vazia indevida foram removidos com verificação de contagem zero.
- Cadastro, login e recuperação ligados à UI com flags de QA; cofre WebCrypto/IndexedDB experimental. O runtime mobile usa armazenamento seguro nativo, ainda sem prova em aparelho. Nenhuma migração PIN instalada em produção. Nenhuma sessão real de produção alterada.
- Regressões visuais: 114 casos aprovados na execução 46689152661; teste real de navegador falhou porque o Vite anterior sem flag PIN permaneceu ativo. Workflow corrigido para usar um servidor único em e4f17f3c0dccfdb4b0821f14106d623d9112a986. Resultado final ainda precisa ser conferido.
- A chave de recuperação de alta entropia é a estratégia experimental sem OTP; a associação Google à mesma identidade, entrega/recuperação confiável da chave, proteção contra abuso de criação de contas, limitação por origem confiável, revogação de JWT já emitido e segurança de armazenamento web exigem revisão antes de produção. O PIN não comprova titularidade do telefone.
- Firebase Hosting mantém o deploy oficial pelo secret existente FIREBASE_SERVICE_ACCOUNT; não é necessário reenviar chave. A versão live não deve ser promovida enquanto os portões de homologação estiverem abertos. A configuração de FCM Android/iOS e assinatura iOS são independentes da credencial Hosting.
