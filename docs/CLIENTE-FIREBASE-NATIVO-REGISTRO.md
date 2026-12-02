# Registro Firebase — App Cliente Salão Premium

## Identificação
- Projeto Firebase: salao-premium
- Package Android e bundle ID iOS: br.com.salaopremium.cliente
- Domínio de hospedagem: salao-premium.web.app (domínio próprio não necessário).
- Não utilizar a identidade de outro produto.

## Bloqueio confirmado
Execução 46711774504: a conta de serviço existente não conseguiu obter o token de administração (PERMISSION_DENIED). A chave de Hosting não deve ser substituída nem ter permissões ampliadas automaticamente. Isso não prova que o aplicativo Android já esteja registrado no Firebase.

## Cadastro Android pelo administrador
1. Abrir https://console.firebase.google.com/project/salao-premium/settings/general.
2. Em Seus apps, procurar o pacote br.com.salaopremium.cliente. Se ausente, adicionar um aplicativo Android com esse pacote.
3. Baixar google-services.json do app correto. Não enviar JSON de conta de serviço.
4. Disponibilizar o arquivo SDK em base64 no secret CUSTOMER_ANDROID_FIREBASE_CONFIG_B64 do repositório. O workflow customer-android-fcm-qa.yml aceita esse secret e valida o projeto e pacote antes de compilar. Não imprimir conteúdo nos logs.
5. Executar a rotina FCM QA e confirmar o APK gerado.

## Aceitação
Instalar a nova identidade, acessar conta QA, permitir notificações, criar um atendimento fictício, confirmar recebimento com o app aberto e em segundo plano, tocar na notificação e verificar o agendamento autorizado. Testar saída/troca de conta e revogação de dispositivo. Registrar evidências sem tokens ou dados pessoais. O APK básico não comprova integração FCM.

iOS exige registro do bundle correto, configuração SDK, APNs e assinatura Apple. A distribuição e a autenticação de produção permanecem dependentes de homologação. Não promover main nem habilitar o PIN QA por causa de um build aprovado.
