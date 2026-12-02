# Portões de liberação da cliente
- Google: código PKCE nativo e vínculo explícito implementados; ativação externa e teste de retorno físico pendentes; flag de vínculo não habilitada.
- Portabilidade: Google vinculado ou recuperação OTP deve manter UUID; PIN antigo em aparelho novo ainda não implementado sem redefinição.
- OTP: retryAfter calculado no banco e código servidor versionado, função publicada ainda v15; concluir implantação autorizada e teste real, sem diminuir quotas.
- Push: payload Android/APNs com alerta genérico e dados para navegação, WebPush preservado; dispatcher QA retornou 503. Testar autorização FCM e entrega/toque em dispositivo real após implantação autorizada. Não registrar tokens.
- Integração: smoke SQL studio-customer-booking-integration.qa.sql executado com rollback e aprovado (reserva própria e convidado, visualização do profissional e painel, bloqueio de claims antigas).
- Segurança: tabelas customer_access_private com RLS e sem SELECT anon/authenticated; advisor registra 25 avisos informativos de RLS sem políticas e 1 advertência de proteção contra senhas vazadas. Revisar configuração antes de produção.
- Visual: testes versão 1.0.9/1.0.10 web passaram; inspeção física e fluxos completos de falha, concorrência, iOS e assinatura ainda pendentes. Sem promover main até cumprir critérios.
