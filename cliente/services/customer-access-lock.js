/** Bloqueio web por encerramento real da sessão. Não guarda PIN nem credenciais. */
/** Recebe a função de logout isolada; uma troca de identidade impede logout da nova conta. */
export async function lockCustomerAccess({signOut,releaseHold=null,isCurrent=()=>true}={}){
 if(typeof signOut!=="function"||typeof isCurrent!=="function")throw new TypeError("Não foi possível bloquear o acesso.");
 if(!isCurrent())return false;
 if(releaseHold){
  // A expiração no servidor permanece como fallback se a reserva não puder ser liberada.
  try{await releaseHold();}catch{/* não impede o encerramento da sessão */}
 }
 if(!isCurrent())return false;
 try{await signOut();}catch{throw new Error("Não foi possível bloquear o acesso. Confira a conexão e tente novamente.");}
 return true;
}
