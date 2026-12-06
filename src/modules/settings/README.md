# Módulo Configurações

Revisão: 24/11/2026. Contrato de manutenção; código localizado não significa homologação. Ver [README mestre](../../../README.md).

## Responsabilidade e arquivos

- Entrada: `src/pages/settings.js`.
- Serviços e componentes: settings.controller.js: bindSettingsEvents; settings.view.js; integração com availability.
- Dados e contratos: organizations, branches, salon_public_profiles, branch_public_profiles; save_public_salon_profile.

## Segurança e permissões

Gestão condicionada ao papel autorizado, RLS e RPC. Publicação voluntária, sem exposição de tabelas operacionais.

## Regras e integrações

Dados do salão e unidade, vitrine pública, horários e identidade visual. Validar endereço, documento, logo, link próprio, edição de matriz e acesso por papel.

## Padrão obrigatório

Separar apresentação, CSS, eventos, serviços, regras e consultas. Documentar arquivos e funções importantes com responsabilidade, entradas/saídas, erros, validações e efeitos. Usar CSS global, modais/listas visuais, máscaras aplicáveis, carregamento discreto e mensagens pt-BR. Preservar dados e tratar falhas de rede, sessão, concorrência e permissões.

## Testes e aceite

Scripts da raiz (via npm run): test:tenant test:availability test:sql-customer-applied-migrations. Executar build e auditoria de estrutura/CSS. Testar em QA com perfis autorizados e negados, dois tenants, filiais distintas, dados controlados e interface desktop/mobile. Não executar escritas de teste em produção. Não marcar concluído sem evidências.

A Vitrine pública oferece preenchimento opcional pelo CEP da unidade. A consulta envia apenas os oito dígitos ao ViaCEP e sugere logradouro, bairro, cidade e UF. Os campos continuam editáveis, e a publicação só muda ao salvar o formulário. Consultas antigas são descartadas ao trocar o CEP ou o contexto da unidade.

Os formulários cadastrais de organização e unidade verificam os dígitos do CPF ou CNPJ antes de enviar a atualização. O documento é opcional e aceita CNPJ alfanumérico. A validação da interface não substitui a política e as restrições do banco.

## Etapa 12 — Administração
Configurações usa seleção local da unidade, independente do filtro global; não troca a filial de trabalho ao abrir ou editar a página. Lista paginada de unidades, gravações vinculadas ao snapshot vigente, validação HTTPS sem credenciais e bloqueio de operações simultâneas com expediente. Os formulários preservam o contrato existente de vitrine pública e horários. A página Unidades confirma o identificador retornado pelo banco, protege matriz também no filtro de escrita, valida documentos e atualiza o seletor global após alterações. Equipe pesquisa nome/função, traduz situações e exige confirmação de atribuição/revogação; ações usam membros ativos e contexto atual.

Recuperar consulta todas as páginas de snapshots ativos não expirados, agrupa operações, conserva os 100 eventos mais recentes de auditoria, confere retorno inteiro positivo dos RPCs e evita submissão simultânea. Campos de primeiro nível com nomes associados a credenciais são omitidos na apresentação de detalhes; isso não é uma política de redaction do banco. Gerente mantém consulta à auditoria; lixeira e ações são restritas a proprietário/admin, conforme políticas SELECT confirmadas em produção. A consulta de schema/RPC foi somente leitura; não foram feitas restaurações, exclusões ou alterações de permissões reais.

Pendências: homologação autenticada multiusuário, concorrência de operações administrativas, verificação completa de vinculação profissional/unidade e controle de acesso no banco, paginação integral de equipe e expediente, configuração de notificações, assinatura/cobrança, antecedência e cancelamento online, publicação/identidade da vitrine e teste de restauração em QA. A seleção de todas as unidades continua sujeita ao RLS.
