# Proposta de autenticação portátil da cliente — revisão de acesso

## Problema confirmado
O PIN atual deriva seu verificador de telefone, PIN e credencial aleatória do aparelho. Não é possível verificar esse PIN em outro aparelho apenas consultando o hash já armazenado. O ambiente QA também contém perfis PIN legados com contato duplicado. Não fundir nem excluir esses perfis automaticamente.

## Objetivo
Manter uma identidade global por cliente, permitir trocar de celular sem guardar chave manual e preservar agendamentos, favoritos e histórico. Não exigir OTP por WhatsApp. Google não deve ser obrigatório. Esta proposta não autoriza a liberação de PIN de seis dígitos como único fator em aparelho desconhecido.

## Fluxo proposto
1. Cadastro: nome, WhatsApp normalizado, nascimento, PIN de seis dígitos e confirmação, e-mail de recuperação comprovado por link/código ou identidade Google vinculada explicitamente. Contato declarado não equivale a telefone verificado.
2. Aparelho habitual: WhatsApp + PIN; credencial segura do aparelho permanece segundo fator transparente.
3. Aparelho novo: WhatsApp + PIN; comprovação do e-mail previamente verificado ou Google previamente vinculado, somente na primeira autorização; emissão de credencial do aparelho; acesso ao mesmo auth.users.id.
4. Recuperação: prova do e-mail previamente verificado ou Google vinculado; redefinição de PIN e revogação das credenciais comprometidas. Não exigir uma chave guardada.
5. Contas legadas: cadastrar método de recuperação durante sessão válida/reautenticação; recuperar com chave anterior enquanto não houver método verificado. Sem qualquer prova existente, encaminhar para verificação assistida; nunca assumir titularidade pelo contato, nome ou nascimento.

## Implementação necessária
- Manter a identidade Supabase existente, evitando criar novo auth.users.id em uma recuperação. Se usar linkIdentity, validar configuração de manual linking, conflitos, preservação do alias técnico ou migração do emissor de sessão. Confirmar que identidade Google pertence à mesma conta, com OAuth PKCE e retorno seguro no APK.
- Introduzir verificador versionado do PIN por conta, independente do segredo do aparelho, derivado no servidor com salt, KDF e pepper protegido. Migração somente depois de prova do PIN no aparelho original ou redefinição após prova de identidade; hashes antigos não são conversíveis.
- Métodos de recuperação verificados separados do email de contato editável; nunca autorizar pela correspondência de e-mail ou telefone informado. Tokens de uso único, expiração, propósito e vínculo à conta; autorização do aparelho transacional, isolamento e RLS, sem exposição de verificador.
- Limitar tentativas por conta e origem confiável, cooldown e proteção contra abuso; respostas genéricas sem enumeração; auditar sem registrar PIN, token ou dados pessoais.
- Manter a proteção contra duplicações novas, resolver legados mediante prova de titularidade de cada identidade; preservar cadastros existentes até resolução.
- Configurar entrega real de e-mail e validar em QA; nunca presumir SMTP, Google OAuth nativo ou manual linking disponíveis.

## Critérios de aceitação
Cadastro → login no aparelho A → instalação limpa no B → mesmo PIN + comprovação de recuperação → mesmo UUID e histórico. Repetir login no B sem segundo desafio. PIN incorreto, prova errada, expirada, reutilizada e de outra conta devem falhar. Testar concorrência, duplicados legados, reautorização, troca de PIN e revogação, perda de aparelho, recuperação por e-mail/Google e Android físico. Não promover main ou habilitar produção até testes concluídos.

Referência: https://supabase.com/docs/guides/auth/auth-identity-linking

## Estado de implementação — 05/12/2026
- PIN de seis dígitos obrigatório em novos cadastros e redefinições. Quatro dígitos apenas para compatibilidade de login legado em aparelho autorizado.
- Banco QA: tabelas privadas de e-mail verificado e desafios instaladas; reserva, cooldown, confirmação e consumo único testados com rollback.
- Vínculo Google web: validação do retorno e da identidade versionada; funcionalidade ainda depende de homologação real.
- Redefinição por e-mail: implementação bloqueada antes de gravar o arquivo de migração; nenhuma alteração aplicada nesta etapa.
- Entrega de e-mail, redefinição de PIN pelo gateway, revogação de sessões Auth e integração web ainda pendentes. A credencial do dispositivo continua obrigatória. Nenhuma liberação pública autorizada por este documento.
