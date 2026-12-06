/**
 * Módulo: authService.js
 * Responsabilidade: encapsular autenticação global da cliente com Supabase Auth.
 * Google e Passkey comprovam a identidade. PIN de seis dígitos não é login
 * autônomo nem recuperação de conta; depende de uma credencial de dispositivo autorizado.
 */
import { supabase } from "../supabase.client.js";
import {nativeRuntime} from "./native-runtime.js";
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_ENVIRONMENT} from "../../src/supabase/config.js";
import {requireGoogleProvider} from "./customer-google-availability.js";
import {createGoogleNativeFlow} from "./customer-google-native.js";
import {createGoogleWebLink} from "./customer-google-web.js";
import { customerAuthError, safeClientRedirect } from "../auth-utils.js";

function unwrap(result, fallback) {
  if (result?.error) {
    const error = new Error(customerAuthError(result.error));
    error.code = result.error.code || "AUTH_ERROR";
    throw error;
  }
  return result?.data ?? null;
}

const googleNative=nativeRuntime?.oauth?createGoogleNativeFlow({auth:supabase.auth,storage:nativeRuntime.storage,origin:new URL(SUPABASE_URL).origin,open:nativeRuntime.oauth.open,close:nativeRuntime.oauth.close}):null;
// O armazenamento é acessado apenas no navegador quando o vínculo QA está habilitado.
const googleWeb=!globalThis.Capacitor?.isNativePlatform?.()?createGoogleWebLink({
 auth:supabase.auth,origin:new URL(SUPABASE_URL).origin,
 storage:{getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value),removeItem:key=>sessionStorage.removeItem(key)},
 navigate:url=>window.location.assign(url)
}):null;
export async function bindGoogleNativeReturn(onError=()=>{}){
 if(!googleNative)return;
 const receive=url=>googleNative.receive(url).catch(error=>onError(customerAuthError(error)));
 await nativeRuntime.oauth.listen(receive);
 const url=await nativeRuntime.oauth.launchUrl();if(url)await receive(url);
}
export async function signInWithGoogle() {
  await requireGoogleProvider({base:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY});
  if(globalThis.Capacitor?.isNativePlatform?.()){if(!googleNative)throw new Error("O acesso Google ainda não está disponível neste aparelho.");return googleNative.start("login");}
  const redirectTo = safeClientRedirect(window.location.origin);
  return unwrap(await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, queryParams: { prompt: "select_account" } }
  }), "Não foi possível iniciar o acesso com Google.");
}

/** Vinculação explícita, liberada somente após homologar preservação do alias PIN. */
export const googleLinkAvailable=SUPABASE_ENVIRONMENT==="qa"&&import.meta.env?.VITE_QA_BUILD==="true"&&import.meta.env?.VITE_CUSTOMER_GOOGLE_LINK_QA==="true";
export async function linkCustomerGoogle(){
 if(!googleLinkAvailable)throw new Error("A conexão do Google ainda está em homologação.");
 await requireGoogleProvider({base:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY,link:true});
 const user=await getCurrentUser();if(!user?.id)throw new Error("Entre na sua conta antes de conectar o Google.");
 if(user.identities?.some(i=>i.provider==="google"))return;
 if(globalThis.Capacitor?.isNativePlatform?.()){if(!googleNative)throw new Error("A conexão Google ainda não está disponível neste aparelho.");return googleNative.start("link");}
 if(!googleWeb)throw new Error("A conexão Google ainda não está disponível neste navegador.");
 return googleWeb.start(user.id,safeClientRedirect(window.location.origin));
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
  return googleLinkAvailable&&googleWeb?googleWeb.verify(data.user):data.user;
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
