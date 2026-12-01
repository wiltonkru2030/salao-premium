# Salão Premium — App Cliente Android/iOS

Base Capacitor 8, separada do Hosting. Identificador proposto: br.com.nexoio.salaopremium.cliente. Confirmar antes de registrar nas lojas.

## Preparação
Node 22+, Android Studio compatível com Capacitor 8; macOS/Xcode 26+ para iOS. Em mobile/, execute npm install e versione o lockfile após verificar dependências. Execute npm run build, npx cap add android e, no macOS, npx cap add ios. Para atualizar use npm run sync:android ou npm run sync:ios. Não configure server.url de produção: o pacote deve conter assets próprios.

## Portões antes de distribuir
- Login principal WhatsApp/PIN com verificação de identidade, limitação de tentativas no servidor e recuperação segura. Google como opção secundária. Não usar PIN como senha pública diretamente nem vincular contas pelo telefone informado.
- OAuth em navegador do sistema, retorno validado por PKCE e deep links; registrar URLs de retorno.
- Sessão em armazenamento seguro nativo, notificações nativas FCM/APNs e abertura de agendamentos; permissões, botão voltar, teclado e áreas seguras.
- Logo oficial, tema e acessibilidade; testes em aparelho Android e iPhone.
- APK assinado para Android; iOS exige assinatura/provisionamento e distribuição Apple. Se distribuir via App Store, avaliar requisitos de Sign in with Apple.
- Nenhum binário ou publicação foi produzido por este scaffold. Não liberar antes da homologação.

Docs: https://capacitorjs.com/docs/v8/getting-started
