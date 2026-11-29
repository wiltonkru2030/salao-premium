import assert from "node:assert/strict";
import { customerAuthError, safeClientRedirect, isInvalidCustomerSession,customerOAuthFailure } from "./auth-utils.js";

assert.match(customerAuthError({ code: "passkey_disabled" }), /ainda não foi habilitada/i);
assert.match(customerAuthError({ code: "webauthn_challenge_expired" }), /demorou muito/i);
assert.match(customerAuthError({ message: "Failed to fetch" }), /internet/i);
assert.equal(safeClientRedirect("https://exemplo.com"), "https://exemplo.com/cliente/");
assert.throws(() => safeClientRedirect("https://exemplo.com", "https://malicioso.com"));
console.log("Testes da autenticação do cliente concluídos.");
assert.equal(isInvalidCustomerSession({status:503}),false);assert.equal(isInvalidCustomerSession({status:401}),true);assert.equal(isInvalidCustomerSession({code:"session_not_found"}),true);assert.equal(isInvalidCustomerSession(new TypeError("offline")),false);
assert.match(customerOAuthFailure("https://example.test/cliente/?error=access_denied&error_description=%3Cscript%3E"),/cancelada/);
assert.equal(customerOAuthFailure("https://example.test/cliente/?code=secret"),null);
assert.match(customerAuthError({code:"PASSKEY_UNAVAILABLE"}),/Google/);
