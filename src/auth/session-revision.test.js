/**
 * Testes do controle de ciclo de vida da sessão, sem chamadas ao Supabase.
 * Protegem contra vazamento de interface entre proprietário e profissional.
 */
import assert from "node:assert/strict";
import { createSessionRevision } from "./session-revision.js";

const guard = createSessionRevision();
const owner = { id: "owner-1" };
const professional = { id: "professional-1" };

assert.equal(guard.observe(owner), true);
const ownerRequest = guard.capture(owner);
assert.equal(guard.isCurrent(ownerRequest), true);
// Refresh não pode invalidar a resolução do tenant ativo.
assert.equal(guard.observe(owner), false);
assert.equal(guard.isCurrent(ownerRequest), true);
// Ao trocar de usuário, o resultado da conta anterior perde validade.
assert.equal(guard.observe(professional), true);
assert.equal(guard.isCurrent(ownerRequest), false);
const professionalRequest = guard.capture(professional);
assert.equal(guard.isCurrent(professionalRequest), true);
// Sign-out invalida até uma resposta que volte depois de novo login no mesmo usuário.
guard.invalidate();
assert.equal(guard.isCurrent(professionalRequest), false);
assert.equal(guard.observe(professional), true);
assert.equal(guard.isCurrent(professionalRequest), false);
assert.equal(guard.isCurrent(guard.capture(professional)), true);
// O retorno sem usuário nunca pode ressuscitar uma consulta antiga.
guard.invalidate();
assert.equal(guard.observe(null), false);
assert.equal(guard.isCurrent(guard.capture(owner)), false);
console.log("Geração de sessão e cancelamento de contexto antigo: OK");

// Uma recuperação da própria conta invalida consultas iniciadas antes do link.
guard.observe(owner);
const preRecovery=guard.capture(owner);
guard.invalidate();
guard.observe(owner);
assert.equal(guard.isCurrent(preRecovery),false);
assert.equal(guard.isCurrent(guard.capture(owner)),true);

import {readFileSync} from "node:fs";
const authSource=readFileSync(new URL("./auth.js",import.meta.url),"utf8");
assert.match(authSource,/if \(passwordRecoveryInProgress \|\| !user/);
assert.match(authSource,/sessionRevision\.isCurrent\(recoveryTicket\)/);
assert.match(authSource,/sessionRevision\.isCurrent\(ticket\) && !passwordRecoveryInProgress/);
assert.match(authSource,/await signOut\(\);\s*passwordRecoveryInProgress = false;/);
assert.match(authSource,/if \(!fullName \|\| !organizationName\)/);
assert.match(authSource,/if \(form\.isConnected\)/);
const authScreenSource=readFileSync(new URL("./auth-screen.js",import.meta.url),"utf8");
assert.match(authScreenSource,/data-auth-switch-account/);
assert.match(authScreenSource,/describeAccessRole\(org\.role\)/);
console.log("Contrato administrativo de autenticação: OK");
