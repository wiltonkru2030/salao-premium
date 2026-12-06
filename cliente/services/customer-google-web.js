/** Vínculo Google no navegador: guarda somente intenção temporária da mesma conta.
 * Nenhum token, PIN, código OAuth ou e-mail é gravado. Supabase mantém PKCE.
 */
const KEY="sp-customer-google-link-v1",TTL=10*60*1000;
const invalid=()=>Object.assign(new Error("Não foi possível confirmar a mesma conta. Entre novamente."),{code:"CUSTOMER_SESSION_MISMATCH"});
export function createGoogleWebLink({auth,storage,origin,navigate,now=Date.now}){
 async function start(userId,redirectTo){
  const verified=await auth.getUser();
  if(verified.error||!userId||verified.data?.user?.id!==userId)throw invalid();
  const result=await auth.linkIdentity({provider:"google",options:{redirectTo,skipBrowserRedirect:true,queryParams:{prompt:"select_account"}}});
  if(result.error)throw result.error;
  const url=new URL(result.data.url);
  if(url.origin!==origin||url.protocol!=="https:"||url.username||url.password||!url.pathname.startsWith("/auth/v1/"))throw invalid();
  storage.setItem(KEY,JSON.stringify({userId,created:now()}));
  try{navigate(url.toString());}catch(error){storage.removeItem(KEY);throw error;}
 }
 // Executar após getUser, antes de carregar qualquer informação da conta.
 function verify(user){
  const raw=storage.getItem(KEY);
  if(!raw)return user;
  storage.removeItem(KEY);
  let pending;try{pending=JSON.parse(raw);}catch{throw invalid();}
  if(!pending?.userId||!Number.isFinite(pending.created)||now()<pending.created||now()-pending.created>TTL||user?.id!==pending.userId)throw invalid();
  // Cancelamento preserva a conta anterior; só a identidade retornada pelo Auth
  // pode indicar que Google foi conectado. Não fundir contas automaticamente.
  return user;
 }
 return {start,verify};
}
