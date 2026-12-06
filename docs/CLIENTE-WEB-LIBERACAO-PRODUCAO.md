# App Cliente Web — estado de liberação (06/12/2026)

## Estado confirmado
- Frontend integrado à main no PR #9 (commit c0f604b2baf62a31411955ac378ff83a0bf546cc).
- Validação de código do frontend aprovada no run 47606468394.
- PIN de seis dígitos em produção. Cadastro exige confirmação WhatsApp.
- Banco live: migrations customer_pin_production_foundation (20261203010753) e customer_pin_production_provisioning (20261203010911), registradas no Supabase.
- Os sete contratos customer_pin_service_* são executáveis exclusivamente pela service_role entre os papéis anon, authenticated e service_role. Conferidos em 06/12.
- SQL dessas duas migrations preservado em docs/sql; não reaplicar automaticamente.
- Código do gateway revisado no commit bad09b4ed14c9f0df070a691c2e3c773e1c02987 da branch cliente-whatsapp-pin. Ainda não implantado em produção.
- Produção não dispõe de customer-pin-access nem dos quatro contratos customer_wa_otp_*; publicação anterior bloqueada por restrição da ferramenta.

## Portões obrigatórios antes da liberação
- [ ] Resolver formalmente a restrição de implantação do backend.
- [ ] Revisar e homologar migração OTP específica de produção, mantendo os contratos exclusivos de serviço e as tabelas privadas protegidas.
- [ ] Validar a configuração WhatsApp, a entrega real de OTP em número de teste autorizado, expiração, tentativa incorreta, reenvio e recuperação.
- [ ] Validar PIN exclusivamente de seis dígitos no servidor, cadastro sem OTP recusado, isolamento de contas e de papéis, sessão persistente e dispositivo não autorizado.
- [ ] Testar Google, Passkey e recuperação sem criar vínculo indevido ou duplicar conta.
- [ ] Validar revogação de sessão e limites de tentativas; confirmar que o painel e o App Profissional continuam funcionando.
- [ ] Aprovar revisão final e implantação do backend; verificar resultados reais.
- [ ] Somente após todos os portões, autorizar a flag live e a promoção do frontend no Firebase; validar o login publicado.

Não há autorização técnica para considerar o acesso PIN publicado enquanto o gateway estiver ausente. Nenhum segredo deve ser registrado neste documento, logs ou repositório. Esta revisão é de documentação, não uma implantação.
