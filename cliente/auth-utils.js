/** Utilitários puros do acesso do cliente; não armazenam credenciais nem dados pessoais. */
export function customerAuthError(error) {
  const code = String(error?.code || error?.error_code || "");
  const message = String(error?.message || "").toLowerCase();
  if (["provider_disabled","oauth_provider_not_enabled","validation_failed"].includes(code)&&/provider|google/i.test(message+" "+code)) return "O acesso Google ainda não foi configurado. Use WhatsApp e PIN.";
  if (code === "identity_already_exists") return "Este Google já está vinculado a outra conta. Não é possível juntar os cadastros automaticamente.";
  if (code === "manual_linking_disabled") return "A conexão com Google ainda não foi liberada.";
  if (code === "access_denied" || error?.name === "NotAllowedError") return "A confirmação foi cancelada ou expirou. Tente novamente.";
  if (["flow_state_expired","flow_state_not_found","bad_code_verifier"].includes(code)) return "O acesso expirou. Inicie novamente pelo Google.";
  if (code === "PASSKEY_UNAVAILABLE") return "A chave de acesso não está disponível neste navegador. Use o Google.";
  if (code === "passkey_disabled") return "A chave de acesso ainda não foi habilitada no SALÃO PREMIUM. Use o Google enquanto a configuração é concluída.";
  if (code === "webauthn_credential_not_found") return "Não encontramos uma chave de acesso cadastrada neste aparelho. Entre com Google e cadastre uma chave.";
  if (code === "webauthn_challenge_expired") return "A confirmação demorou muito. Tente novamente.";
  if (code === "email_not_confirmed" || code === "phone_not_confirmed") return "É necessário confirmar sua conta antes de usar a chave de acesso.";
  if (message.includes("cancel")) return "A operação foi cancelada.";
  if (message.includes("network") || message.includes("fetch")) return "Não foi possível conectar. Confira sua internet e tente novamente.";
  return "Não foi possível concluir o acesso. Tente novamente ou escolha outra forma de entrar.";
}

export function safeClientRedirect(origin, pathname = "/cliente/") {
  const base = new URL(pathname, origin);
  if (base.origin !== origin) throw new Error("Destino de retorno inválido.");
  return base.toString();
}
/** Separa sessão inválida de indisponibilidade temporária; não encerra conta por erro de rede. */
export function isInvalidCustomerSession(error){
 return error?.name==="AuthSessionMissingError"||[401,403].includes(error?.status)||["session_not_found","refresh_token_not_found","bad_jwt","user_not_found","session_expired","CUSTOMER_SESSION_MISMATCH"].includes(error?.code);
}
/** Aceita somente erros OAuth conhecidos e nunca exibe descrição ou token vindos da URL. */
export function customerOAuthFailure(href){
 const url=new URL(href),hash=new URLSearchParams(url.hash.slice(1));
 const value=url.searchParams.get("error_code")||url.searchParams.get("error")||hash.get("error_code")||hash.get("error");
 if(!value)return null;
 return customerAuthError({code:value});
}
