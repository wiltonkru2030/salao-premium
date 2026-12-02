# Salão Premium — App Cliente Android/iOS

Base Capacitor 8, separada do Hosting. Identificador proposto: br.com.salaopremium.cliente. Confirmar antes de registrar nas lojas.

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

## Notificações nativas (etapa de integração)
A central da cliente seleciona o adaptador nativo apenas quando o bridge Capacitor disponibiliza FirebaseMessaging; no navegador mantém o Web Push. O adaptador usa consentimento por identidade no cofre seguro, restaura inscrição após reabertura, descarta callbacks de sessão antiga e abre avisos pela RPC autenticada. Testes simulados em test:customer-auth.
Ainda não se considera push nativo ativo: registrar o app Android com package br.com.salaopremium.cliente e o app iOS com o mesmo bundle ID no projeto Firebase correto; instalar a versão compatível do plugin @capacitor-firebase/messaging (8.x, fixar versão e lockfile); incorporar google-services.json e GoogleService-Info.plist dos respectivos apps; configurar APNs e capabilities no iOS. Não colocar chaves privadas no Git. O transporte atual envia data-only Web Push, portanto o envio nativo em segundo plano também exige contrato de plataforma no backend e testes de entrega. Sem esses requisitos, o bridge permanece indisponível e o APK QA não afirma receber push nativo.

## Identidade independente do Salão Premium
O identificador nativo `br.com.salaopremium.cliente` não depende da compra de domínio. O projeto Firebase continua `salao-premium`. Não utilizar identificadores ou domínios de outros produtos. A troca do identificador do APK QA anterior cria um aplicativo separado no Android; não desinstalar a versão anterior antes de confirmar o acesso na nova instalação e guardar a chave de recuperação. O mesmo identificador será usado no registro iOS.

## Ícone e abertura nativos
A compilação gera os recursos Android e iOS a partir do mesmo símbolo oficial usado pelo cabeçalho e tela de login. `python mobile/prepare-brand.py android|ios` aplica a marca aos recursos de launcher, ícones adaptativos, AppIcon e imagens de abertura existentes no projeto Capacitor. Os arquivos originais permanecem intactos; Pillow 11.3.0 é instalado no CI. Confirmar a aparência na instalação física, inclusive máscara circular e modo escuro.
