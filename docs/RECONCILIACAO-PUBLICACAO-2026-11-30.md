# Reconciliação de publicação — 30/11/2026

**Estado: bloqueada até ensaio de restauração e validação.** Não executar este documento como SQL, não executar db push ou migration repair. A lista abaixo define a ordem de revisão e os portões; não é uma sequência automaticamente aplicável.

Inventário atual: QA 152, produção 105, 103 correspondências por nome normalizado, 49 registros exclusivos QA e 2 ondas exclusivas produção. Correspondência nominal não é equivalência semântica. Foram comparadas 263 assinaturas QA e 175 produção: 89 ausentes em produção, 29 com hash de definição distinto, 1 exclusiva de produção. Políticas: 149 QA, 129 produção, 20 ausentes (17 restritivas e 3 da tabela de atribuições), 0 definições comuns diferentes. Preservar o event trigger ensure_rls de produção.

## Ordem proposta

| Onda | Escopo | Registros QA | Dependências |
|---|---|---:|---|
| A | Escopo da equipe por filial e segurança | 8 | — |
| B | Autenticação profissional coordenada | 3 | A |
| C | Agenda e operação profissional | 14 | A, B |
| D | Financeiro e idempotência | 3 | A, C |
| E | Cliente: vitrine, reserva e histórico | 8 | A, C, D |
| F | Notificações e carteira | 9 | B, C, E |
| G | Privacidade | 1 | E |
| X | Experimentos revertidos — não publicar | 3 | — |

### A. Escopo da equipe por filial e segurança
Ensaiar atribuição de filiais, políticas e RPCs financeiras; preservar proprietário e catálogo.

- `20261124121336 scope_staff_to_assigned_branches` — candidate_requires_rehearsal — supabase/migrations/20261124121304_scope_staff_to_assigned_branches.sql
- `20261124121740 enforce_unit_scope_for_staff` — candidate_requires_rehearsal — supabase/migrations/20261124121700_enforce_unit_scope_for_staff.sql
- `20261124121952 constrain_linked_financial_staff_operations` — candidate_requires_rehearsal — supabase/migrations/20261124121910_constrain_linked_financial_staff_operations.sql
- `20261124122107 scope_agenda_workflows_to_assigned_units` — candidate_requires_rehearsal — supabase/migrations/20261124122045_scope_agenda_workflows_to_assigned_units.sql
- `20261124122310 scope_service_package_management` — candidate_requires_rehearsal — supabase/migrations/20261124122253_scope_service_package_management.sql
- `20261124214852 scope_expense_cancellation_to_assigned_units` — candidate_requires_rehearsal — supabase/migrations/20261124214835_scope_expense_cancellation_to_assigned_units.sql
- `20261124125215 support_alphanumeric_cnpj` — candidate_requires_rehearsal — supabase/migrations/20261124125028_support_alphanumeric_cnpj.sql
- `20261130232550 revoke_legacy_anonymous_table_grants_qa` — candidate_requires_rehearsal — supabase/migrations/20261130232550_revoke_legacy_anonymous_table_grants_qa.sql

### B. Autenticação profissional coordenada
Liberar junto de CPF login, manage e complete password Edge; testar senha provisória, troca, revogação. Nunca instalar gate isolado.

- `20261127022502 professional_password_server_gate` — candidate_requires_rehearsal — supabase/migrations/20261127022502_professional_password_server_gate.sql
- `20261127031423 serialize_professional_auth_operations` — candidate_requires_rehearsal — supabase/migrations/20261127031423_serialize_professional_auth_operations.sql
- `20261127034151 enforce_professional_gate_in_legacy_membership_reads` — candidate_requires_rehearsal — supabase/migrations/20261127034151_enforce_professional_gate_in_legacy_membership_reads.sql

### C. Agenda e operação profissional
Reconciliar ondas consolidadas já existentes. Restaurar contratos finais e filial explícita; não reexecutar workspace sobre código final.

- `20261126223517 professional_own_appointment_status` — reconcile_existing_production_wave — supabase/migrations/20261126223517_professional_own_appointment_status.sql
- `20261126224857 professional_reschedule_own_appointment` — candidate_requires_rehearsal — supabase/migrations/20261126224857_professional_reschedule_own_appointment.sql
- `20261126225113 professional_create_own_appointment` — candidate_requires_rehearsal — supabase/migrations/20261126225113_professional_create_own_appointment.sql
- `20261127013218 professional_workspace_unit_and_finance` — historical_snapshot_only — fonte histórica remota; revisar antes de consolidar
- `20261127013332 professional_workspace_group_booking` — historical_snapshot_only — fonte histórica remota; revisar antes de consolidar
- `20261127014207 professional_unit_customer_registration` — candidate_requires_rehearsal — supabase/migrations/20261127014207_professional_unit_customer_registration.sql
- `20261127014343 professional_unit_direct_booking` — candidate_requires_rehearsal — supabase/migrations/20261127014343_professional_unit_direct_booking.sql
- `20261127014921 professional_unit_service_management` — candidate_requires_rehearsal — supabase/migrations/20261127014921_professional_unit_service_management.sql
- `20261127015204 professional_individual_attendance` — candidate_requires_rehearsal — supabase/migrations/20261127015204_professional_individual_attendance.sql
- `20261127020319 professional_order_item_management_guard` — candidate_requires_rehearsal — supabase/migrations/20261127020319_professional_order_item_management_guard.sql
- `20261127020921 professional_app_private_preferences` — candidate_requires_rehearsal — supabase/migrations/20261127020921_professional_app_private_preferences.sql
- `20261127030720 professional_explicit_branch_operations` — candidate_requires_rehearsal — supabase/migrations/20261127030720_professional_explicit_branch_operations.sql
- `20261127160724 professional_own_working_hours` — candidate_requires_rehearsal — supabase/migrations/20261127160724_professional_own_working_hours.sql
- `20261127160754 professional_own_booking_slots` — candidate_requires_rehearsal — supabase/migrations/20261127160754_professional_own_booking_slots.sql

### D. Financeiro e idempotência
Teste de concorrência real, recebimentos parciais, repasse, estorno e recuperação de resposta perdida; flag coordenada.

- `20261127021953 cumulative_partial_commission_rounding` — candidate_requires_rehearsal — supabase/migrations/20261127021953_cumulative_partial_commission_rounding.sql
- `20261127024921 protect_commission_payout_unit_and_refund_lock` — candidate_requires_rehearsal — supabase/migrations/20261127024921_protect_commission_payout_unit_and_refund_lock.sql
- `20261127025649 service_order_payment_idempotency` — candidate_requires_rehearsal — supabase/migrations/20261127025649_service_order_payment_idempotency.sql

### E. Cliente: vitrine, reserva e histórico
Preservar preços, bloqueios, atendimento individual e grupo, cancelar e pagar corretamente. Reconciliar definições finais de comanda, cancelamento, trigger e permissões.

- `20261130173247 public_salon_profile_details` — candidate_requires_rehearsal — supabase/migrations/20261130173247_public_salon_profile_details.sql
- `20261130175153 customer_atomic_service_group_qa` — candidate_requires_rehearsal — supabase/migrations/20261130175153_customer_atomic_service_group_qa.sql
- `20261130210908 customer_group_booking_recovery_qa` — candidate_requires_rehearsal — supabase/migrations/20261130210908_customer_group_booking_recovery_qa.sql
- `20261130211212 customer_appointment_history_details_qa` — candidate_requires_rehearsal — supabase/migrations/20261130211212_customer_appointment_history_details_qa.sql
- `20261130211514 customer_individual_appointment_changes_qa` — candidate_requires_rehearsal — supabase/migrations/20261130211514_customer_individual_appointment_changes_qa.sql
- `20261130214138 customer_group_order_integrity_qa` — candidate_requires_rehearsal — supabase/migrations/20261130214138_customer_group_order_integrity_qa.sql
- `20261130214521 professional_customer_group_attendance_qa` — candidate_requires_rehearsal — supabase/migrations/20261130214521_professional_customer_group_attendance_qa.sql
- `20261130214957 professional_customer_group_cancellation_qa` — candidate_requires_rehearsal — supabase/migrations/20261130214957_professional_customer_group_cancellation_qa.sql

### F. Notificações e carteira
Preservar release profissional atual; transporte de QA não copiar diretamente, usar configuração/segredos de produção; teste físico; wallet após anúncio.

- `20261127021133 professional_notifications_inbox` — reconcile_existing_production_wave — supabase/migrations/20261127021133_professional_notifications_inbox.sql
- `20261127031208 professional_fcm_device_delivery_queue` — reconcile_existing_production_wave — supabase/migrations/20261127031208_professional_fcm_device_delivery_queue.sql
- `20261127213814 professional_notification_actor_titles_and_destination` — reconcile_existing_production_wave — supabase/migrations/20261127213814_professional_notification_actor_titles_and_destination.sql
- `20261128040858 professional_qa_short_lived_dispatch_wake` — environment_specific — supabase/migrations/20261128040858_professional_qa_short_lived_dispatch_wake.sql
- `20261129130605 customer_push_private_device_queue` — candidate_requires_rehearsal — supabase/migrations/20261129130605_customer_push_private_device_queue.sql
- `20261129131257 customer_push_dispatch_wake_qa` — environment_specific — supabase/migrations/20261129131257_customer_push_dispatch_wake_qa.sql
- `20261129181640 customer_appointment_reminders_qa` — candidate_requires_rehearsal — supabase/migrations/20261129181640_customer_appointment_reminders_qa.sql
- `20261129214957 customer_coupon_announcements_qa` — candidate_requires_rehearsal — supabase/migrations/20261129214957_customer_coupon_announcements_qa.sql
- `20261130211752 customer_coupon_wallet_qa` — candidate_requires_rehearsal — supabase/migrations/20261130211752_customer_coupon_wallet_qa.sql

### G. Privacidade
Operador, canal de resposta, retenção e documentos legais aprovados antes de habilitar.

- `20261130213425 customer_privacy_requests_qa` — candidate_requires_rehearsal — supabase/migrations/20261130213425_customer_privacy_requests_qa.sql

### X. Experimentos revertidos — não publicar
Excluir do plano. Histórico apenas.

- `20261127035828 professional_push_cron_dispatch_tickets` — excluded_reverted — fonte histórica remota; revisar antes de consolidar
- `20261127035856 protect_professional_push_http_queue` — excluded_reverted — fonte histórica remota; revisar antes de consolidar
- `20261127035937 revert_experimental_professional_push_cron` — excluded_reverted — fonte histórica remota; revisar antes de consolidar

## Ondas consolidadas que já existem em produção
- 20261126234009 release_professional_appointment_actions
- 20261127214214 professional_notification_release_wave

Não substituir definições atuais com migrations profissionais antigas. Os dois snapshots de workspace foram recuperados do histórico QA e preservados **fora da pasta ativa**, em docs/migrations/qa-historical/. São evidência, não migrations de publicação. Os três experimentos revertidos do cron nunca devem ser reaplicados. A configuração de wake QA não deve ser transplantada diretamente. A migration de CNPJ pode ser revisada independentemente, mas o contrato de cadastro depende dos consumidores.

## Preflight
Contagens de memberships administrativos ativos em produção (não identificadores): owner=3. Antes da onda A, confirmar de novo e atribuir filiais apenas com dados autorizados; não inventar vínculo de gerente/recepção. Preparar backup e restauração ensaiada, migração consolidada por onda e rollback específico. Nenhum teste de concorrência real, backup restaurado, push físico ou publicação foi realizado nesta etapa.

Arquivo de evidência: docs/migrations/release-reconciliation-2026-11-30.json. Todos os 49 registros exclusivos foram classificados exatamente uma vez. As funções foram comparadas por assinatura e MD5 do texto de definição; hashes detectam diferença textual, não provam comportamento.
