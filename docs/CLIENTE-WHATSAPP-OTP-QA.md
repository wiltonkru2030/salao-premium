# WhatsApp OTP QA
Meta Cloud API, modelo AUTHENTICATION com botão COPY_CODE, pt_BR, validade 10 minutos. Sem domínio próprio ou webhook para envio.
Secrets da Edge Function no projeto eaiutjqvyesboldcznyr:
CUSTOMER_WHATSAPP_PHONE_NUMBER_ID (ID, não número)
CUSTOMER_WHATSAPP_ACCESS_TOKEN (token de usuário do sistema com whatsapp_business_messaging)
CUSTOMER_WHATSAPP_OTP_TEMPLATE (salao_premium_codigo)
CUSTOMER_WHATSAPP_GRAPH_VERSION (v26.0; confirmar versão no painel Meta)
CUSTOMER_WHATSAPP_OTP_ENABLED (true somente depois de configurar template aprovado e credenciais).
Sem flag, recuperação legada preservada; produção não habilitada. Com flag, novas contas exigem OTP. Contas legadas sem telefone comprovado e duplicadas não são recuperadas automaticamente: exigem migração autenticada ou verificação assistida. Recuperação por OTP redefine PIN e revoga credenciais antigas; login em aparelho novo com mesmo PIN ainda não implementado. Limites QA: 3 envios/h por número, 60s entre envios, 30 solicitações/h globais, 5 tentativas por desafio, 10 min, uso único. Revisar orçamento/abuso para produção, adicionar teste de entrega e monitoramento. Não registrar segredos/OTP.