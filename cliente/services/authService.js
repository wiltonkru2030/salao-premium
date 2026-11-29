/**
 * Módulo: authService.js
 * Responsabilidade: encapsular autenticação global da cliente com Supabase Auth.
 * Google e Passkey comprovam a identidade. PIN de quatro dígitos não é login
 * autônomo nem recuperação de conta; depende de armazenamento seguro nativo.
 */
import { supabase } from "../supabase.client.js";
import { customerAuthError, safeClientRedirect } from "../auth-utils.js";

function unwrap(result, fallback) {
  if (result?.error) {
    const error = new Error(customerAuthError(result.error));
    error.code = result.error.code || "AUTH_ERROR";
    throw error;
  }
  return result?.data ?? null;
}

export async function signInWithGoogle() {
  const redirectTo = safeClientRedirect(window.location.origin);
  return unwrap(await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, queryParams: { prompt: "select_account" } }
  }), "Não foi possível iniciar o acesso com Google.");
}

/** Verifica suporte antes de iniciar a cerimônia WebAuthn; Google permanece disponível. */
function requirePasskeySupport(method){
 if(!globalThis.isSecureContext||!globalThis.PublicKeyCredential||typeof supabase.auth[method]!=="function")throw new Error(customerAuthError({code:"PASSKEY_UNAVAILABLE"}));
}
export async function signInWithPasskey() {
  requirePasskeySupport("signInWithPasskey");
  try{return unwrap(await supabase.auth.signInWithPasskey());}catch(error){if(error?.name==="NotAllowedError")throw new Error(customerAuthError(error));throw error;}
}

export async function registerPasskey() {
  requirePasskeySupport("registerPasskey");
  const user=await getCurrentUser();
  if(!user?.id)throw new Error("Entre na sua conta antes de cadastrar uma chave de acesso.");
  try{return unwrap(await supabase.auth.registerPasskey());}catch(error){if(error?.name==="NotAllowedError")throw new Error(customerAuthError(error));throw error;}
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(customerAuthError(error));
  return data.session;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if(error){const failure=new Error(customerAuthError(error));failure.code=error.code;failure.status=error.status;failure.name=error.name||"Error";throw failure;}
  return data.user;
}

// Encerrar somente a Área da Cliente, mantendo painel e aplicativo profissional.
export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw new Error(customerAuthError(error));
}

export function subscribeToAuthChanges(callback) {
  if (typeof callback !== "function") throw new TypeError("Callback de autenticação inválido.");
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}
