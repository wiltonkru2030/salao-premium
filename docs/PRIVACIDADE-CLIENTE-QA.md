# Privacidade da cliente — preparação de homologação

A fila privada registra solicitações da própria identidade. Não representa conclusão, exclusão automática ou canal comercial publicado. O operador autorizado deve ser designado antes da produção. A aplicação não permite que proprietários de salões consultem solicitações globais de outras contas.

## Antes de publicar
- Identificar responsável pela plataforma e respectivos canais de contato; definir relação com estabelecimentos.
- Aprovar conteúdo dos termos e política, finalidades, compartilhamentos, retenção, atendimento de solicitações e responsabilidades. Não inventar dados empresariais ou registrar aceite de rascunho.
- Definir fluxo de verificação da identidade e acompanhamento, resposta e registro de atendimento por operador autorizado, com controle de acesso e auditoria.
- Definir exportação e eliminação/anônimização compatíveis com registros operacionais e obrigações aplicáveis. Revisar FK RESTRICT e retenção antes de qualquer exclusão Auth; não apagar comandas, caixa ou agenda automaticamente.
- Publicar versões oficiais e implementar aceite auditável por versão após aprovação; testar nova versão, recusa e revisão.
- Confirmar segurança de sessões em múltiplos aparelhos, sem revogar sessão de outros portais por engano.

## Estado técnico
QA tem request_customer_privacy e list_my_customer_privacy_requests. Ambas derivam auth.uid(). A tabela privada não é acessível a anon/authenticated. Não há rotina de exclusão, envio de e-mail ou painel do operador nesta onda. O registro é exclusivo de homologação. O PIN próprio ainda depende de armazenamento seguro nativo.
