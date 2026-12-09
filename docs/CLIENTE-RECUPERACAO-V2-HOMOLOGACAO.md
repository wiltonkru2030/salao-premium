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
