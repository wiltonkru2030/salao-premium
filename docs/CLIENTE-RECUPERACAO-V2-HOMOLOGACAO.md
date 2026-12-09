# Cliente — recuperação V2: homologação SQL

Data: 2026-12-09. Ambiente: QA (eaiutjqvyesboldcznyr).
Candidato: docs/sql/customer-whatsapp-recovery-v2.draft.sql, blob 9eb2ccb651f3375a7926728649b3a22132c844fd.

## Evidência desta etapa

Execução transacional BEGIN / candidato SQL / DO com identidade e digests sintéticos / SELECT de resultado / ROLLBACK. Nenhum HTTP para Meta ou Auth, nenhuma mensagem enviada. Resultado PASS. Consulta posterior ao catálogo confirmou zero funções V2 instaladas.

- RPCs V2 não executáveis por anon ou authenticated.
- Conta sem telefone confirmado não é selecionada para recuperação sem chave.
- Chave válida permite reservar desafio, respeitando intervalo de reenvio.
- Dispositivo incorreto, código incorreto, ausência de chave e chave incorreta recusados.
- Código e chave corretos permitem confirmar o vínculo do telefone e recuperar a mesma identidade.
- Reutilização do desafio recusada.
- Dispositivo anterior revogado e chave rotacionada.
- Próxima recuperação do vínculo confirmado funcionou sem exigir chave.

## Portões ainda pendentes

1. Desenhar e homologar cadastro de telefone não confirmado sem exclusividade sobre o número; preservar vínculos verificados e impedir associação automática a históricos.
2. Revisar bloqueios de concorrência, alteração de telefone e colisão de vínculos, inclusive testes de múltiplas identidades.
3. Integrar a Edge Function e o frontend: a chave deve ser fornecida antes de solicitar o primeiro OTP para contato não confirmado; nunca enviar mensagem no cadastro simplificado.
4. Homologar login, recuperação, limites, falhas e Auth HTTP em QA. Não confundir teste SQL com emissão de sessão real.
5. Somente promover após revisão; manter configuração de produção, funções V1 e regras atuais até haver implantação autorizada e compatibilidade confirmada.

A regra proposta pede chave de recuperação e OTP na primeira recuperação de uma conta com telefone ainda não confirmado. Não equivale a recuperação apenas por telefone desde o primeiro cadastro. Essa decisão precisa ser explicitada no fluxo.

Produção não foi alterada nesta etapa.

## Integração candidata

- SQL provisório: `docs/sql/customer-pin-unverified-enrollment.draft.sql`.
- Gateway candidato: `docs/drafts/customer-pin-access-v2.qa.ts`.
- O gateway mantém o fluxo V1 por padrão; o modo provisório só pode ser solicitado no ambiente QA, mediante prontidão SQL e configuração WhatsApp. Não é uma instrução de ativação ou implantação.
- No modo candidato, a inscrição não solicita OTP e retorna uma chave de recuperação. A primeira redefinição de uma identidade não confirmada exige chave e OTP; a redefinição posterior de vínculo confirmado usa OTP.
- O frontend informa a chave antes de reservar o desafio, invalida o desafio quando telefone/chave mudam e conserva o limite de reenvio.
- Testes App validation, Agenda e Professional visual browser do commit fca612daf4518e5244e2cb3ad9debed1457d26d9 concluídos com sucesso.

### Impedimento de homologação

A execução do teste combinado de cadastro provisório e múltiplas identidades em QA foi bloqueada pelas configurações de segurança do ambiente. Não foi repetida por outra via. Não houve implantação SQL ou Edge V2 nesta etapa. A validação anterior de recuperação V2 isolada não cobre este novo contrato de cadastro.

Antes de liberar, a revisão autorizada precisa confirmar isolamento de múltiplas identidades, vínculo único confirmado, concorrência, alteração de telefone, ausência de associação indevida a históricos, limites contra cadastros abusivos e compatibilidade de recuperação durante rollback. Validar a emissão real de sessão e entrega de OTP em QA. A função de prontidão apenas confirma presença de objetos; não substitui esses testes. Não aplicar os candidatos em produção.

### Revisão de prontidão — NÃO LIBERAR

O candidato QA foi endurecido para rejeitar qualquer projeto diferente de homologação, inclusive quando os secrets de produção estiverem ativos (commit f10faa0f8060f7a15bdd8b3ae21a4e44a2feb391).

Riscos restantes que impedem promoção:
- A recuperação V1 verifica unicidade do número em customer_profiles. Após permitir contatos provisórios duplicados, reverter para V1 pode impedir recuperação de uma conta confirmada. Uma reversão segura precisa preservar a recuperação V2 para identidades já inscritas.
- Uma conta provisória pode informar um telefone já associado a outra pessoa. Mesmo sem vincular automaticamente históricos, fluxos de agenda, contato e associação assistida precisam tratar esse número como não confirmado.
- O bloqueio atual de alteração de telefone para a identidade provisória exige um fluxo seguro de troca do número antes de liberar comercialmente.
- As verificações de presença dos contratos SQL não comprovam isolamento nem adequação das permissões; revisão e homologação integradas continuam obrigatórias.

Decisão: interromper a promoção V2 até revisão autorizada e validação em QA. Não repetir a execução bloqueada por outro mecanismo. O login publicado V1 permanece inalterado. Nenhuma alteração de secrets é necessária agora.
