# Ativação Google QA — configuração externa
Estado confirmado em 02/12/2026: GOOGLE_QA_PROVIDER_ENABLED=false; GOOGLE_QA_MANUAL_LINKING=false.
1. Google Cloud Console, projeto do Salão Premium: configurar tela de consentimento, adicionar conta de teste, criar OAuth Client ID tipo Web application.
2. URI de redirecionamento autorizado do cliente Google: https://eaiutjqvyesboldcznyr.supabase.co/auth/v1/callback
3. Supabase QA: Authentication > Sign In / Providers > Google. Inserir Client ID e Client Secret diretamente no painel; ativar Google. Não registrar segredo no Git/chat.
4. Authentication > URL Configuration: adicionar br.com.salaopremium.cliente://auth/callback e https://salao-premium--professional-qa-iwl6ur33.web.app/cliente/ exatamente.
5. Testar retorno com conta QA. Habilitar manual linking somente com escopo QA e validar explicitamente preservação do UUID e alias técnico antes de liberar VITE_CUSTOMER_GOOGLE_LINK_QA.
6. Não criar cadastro Google para usuário já registrado via PIN sem verificar titularidade; não fundir por nome, telefone ou email declarado.
Referências: https://supabase.com/docs/guides/auth/social-login/auth-google e https://supabase.com/docs/guides/auth/auth-identity-linking.
O app consulta /auth/v1/settings antes de abrir o navegador e apresenta mensagens de configuração desativada, conexão e vinculação não liberada.
