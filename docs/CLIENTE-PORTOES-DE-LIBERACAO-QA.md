# Portões de liberação da cliente
- Google: código PKCE nativo e vínculo explícito implementados; ativação externa e teste de retorno físico pendentes; flag de vínculo não habilitada.
- Portabilidade: Google vinculado ou recuperação OTP deve manter UUID; PIN antigo em aparelho novo ainda não implementado sem redefinição.
- OTP: retryAfter calculado no banco e código servidor versionado, função publicada ainda v15; concluir implantação autorizada e teste real, sem diminuir quotas.
- Push: payload Android/APNs com alerta genérico e dados para navegação, WebPush preservado; dispatcher QA retornou 503. Testar autorização FCM e entrega/toque em dispositivo real após implantação autorizada. Não registrar tokens.
- Integração: smoke SQL studio-customer-booking-integration.qa.sql executado com rollback e aprovado (reserva própria e convidado, visualização do profissional e painel, bloqueio de claims antigas).
- Segurança: tabelas customer_access_private com RLS e sem SELECT anon/authenticated; advisor registra 25 avisos informativos de RLS sem políticas e 1 advertência de proteção contra senhas vazadas. Revisar configuração antes de produção.
- Visual: testes versão 1.0.9/1.0.10 web passaram; inspeção física e fluxos completos de falha, concorrência, iOS e assinatura ainda pendentes. Sem promover main até cumprir critérios.


## Reconciliação de produção — 02/12/2026
Inspeção somente leitura dos dois bancos, sem copiar dados nem aplicar migrações.
- Produção: 108 migrações registradas. QA: 166 migrações. A diferença de contagem não é um plano de migração; há ondas consolidadas e objetos exclusivos de teste.
- Presente nos dois bancos: get_my_customer_appointments_detail.
- Presentes em QA, ausentes no esquema público da produção: customer_wa_otp_reserve, get_my_guest_bookings, confirm_customer_guest_booking, set_customer_push_device, claim_customer_push_deliveries, change_my_customer_appointment.
- Edge Functions: customer-pin-access v15 ativa apenas em QA; dispatch-professional-push v18 QA e v2 produção. O diagnóstico de falhas FCM está versionado, não implantado.
- O adaptador PIN e o serviço de autenticação contêm restrições explícitas ao ambiente QA; não basta copiar o código ou ativar uma flag no build live.
- APK Android FCM QA 1.0.12 compilado na execução 46965361464. App validation e Agenda tests aprovados em 072c2e1. Compilação não comprova entrega FCM, OTP ou login Google físico.
- PR #7 sem conflitos na consulta; continua em rascunho.

### Sequência obrigatória de promoção
1. Validar a atualização OTP e o diagnóstico FCM em QA; confirmar Google pelo console e executar os fluxos em aparelho real.
2. Revisar dependências e permissões das migrações da cliente; gerar um conjunto de migrações de produção específico, sem instalar tickets, fixtures, rotinas de teste ou credenciais QA.
3. Definir configuração de ambiente para o gateway PIN, push e OAuth, com revisão de isolamento e proteção de tentativas. Preservar identidades e histórico de produção.
4. Verificar backup recuperável e plano de reversão; aplicar contratos compatíveis antes de habilitar novas funções na interface.
5. Testar em produção com contas de teste autorizadas, sem expor segredos; somente após aprovação atualizar o manifesto live, publicar Firebase e verificar os três aplicativos.
