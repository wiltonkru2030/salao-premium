/** Retorno OAuth nativo: PKCE do Supabase, prazo curto, destino exato e solicitação local.
 * Não aceita access_token/refresh_token em deep links; nunca registra códigos ou URLs.
 */
export const GOOGLE_CALLBACK="br.com.salaopremium.cliente://auth/callback";
const KEY="customer-google-flow-v1",TTL=10*60*1000;
export function parseGoogleCallback(value){
 try{
  const u=new URL(value);
  if(u.protocol!=="br.com.salaopremium.cliente:"||u.hostname!=="auth"||u.pathname!=="/callback"||u.username||u.password||u.port||u.hash)return null;
  if(u.searchParams.has("access_token")||u.searchParams.has("refresh_token")||u.searchParams.getAll("code").length>1)return null;
  if(u.searchParams.has("error")||u.searchParams.has("error_code"))return {error:true};
  const code=u.searchParams.get("code");
  return code&&code.length<=2048&&/^[A-Za-z0-9_.~-]+$/.test(code)?{code}:null;
 }catch{return null;}
}
export function createGoogleNativeFlow({auth,storage,open,close=async()=>{},origin,now=Date.now}){
 let busy=false;
 const fail=()=>new Error("Não foi possível concluir o acesso com Google. Inicie novamente.");
 async function start(kind="login"){
  if(busy)throw new Error("Já existe uma confirmação em andamento.");
  busy=true;
  try{
   const user=kind==="link"?(await auth.getUser()).data?.user:null;
   if(kind==="link"&&!user?.id)throw fail();
   const options={redirectTo:GOOGLE_CALLBACK,skipBrowserRedirect:true,queryParams:{prompt:"select_account"}};
   const result=kind==="link"?await auth.linkIdentity({provider:"google",options}):await auth.signInWithOAuth({provider:"google",options});
   if(result.error)throw result.error;
   const url=new URL(result.data.url);
   if(url.origin!==origin||url.protocol!=="https:"||url.username||url.password||!url.pathname.startsWith("/auth/v1/"))throw fail();
   await storage.setItem(KEY,JSON.stringify({kind,userId:user?.id||null,created:now()}));
   await open(url.toString());
  }catch(error){await storage.removeItem(KEY).catch(()=>{});throw error;}
  finally{busy=false;}
 }
 async function receive(url){
  const callback=parseGoogleCallback(url);
  if(!callback||busy)return false;
  busy=true;
  try{
   let pending;try{pending=JSON.parse(await storage.getItem(KEY)||"null");}catch{pending=null;}
   if(!pending||!["login","link"].includes(pending.kind)||!Number.isFinite(pending.created)||now()<pending.created||now()-pending.created>TTL){await storage.removeItem(KEY);return false;}
   await storage.removeItem(KEY);
   if(callback.error)throw new Error("O acesso pelo Google foi cancelado ou expirou. Tente novamente.");
   const before=await auth.getSession();
   if(before.error||(pending.kind==="link"?before.data?.session?.user?.id!==pending.userId:!!before.data?.session))throw fail();
   const result=await auth.exchangeCodeForSession(callback.code);
   if(result.error||!result.data?.session?.user?.id)throw fail();
   const verified=await auth.getUser();
   const user=verified.data?.user;
   if(verified.error||user?.id!==result.data.session.user.id||(pending.kind==="link"&&user.id!==pending.userId)||!user.identities?.some(i=>i.provider==="google")){
    await auth.signOut({scope:"local"});throw fail();
   }
   return true;
  }finally{busy=false;await close().catch(()=>{});}
 }
 return {start,receive};
}
