/** Consulta somente os indicadores públicos do Auth, sem dados de cliente.
 * Não inicia OAuth enquanto o provedor estiver desativado ou indisponível.
 */
export async function requireGoogleProvider({base,key,link=false,fetchImpl=fetch}={}){
 let settings;
 try{
  const response=await fetchImpl(new URL("/auth/v1/settings",base).toString(),{headers:{apikey:key},cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error("settings");
  settings=await response.json();
 }catch{throw new Error("Não foi possível verificar o acesso Google. Confira sua conexão ou tente novamente. Seu WhatsApp e PIN continuam disponíveis.");}
 if(settings?.external?.google!==true)throw new Error("O acesso Google ainda não está disponível. Entre com WhatsApp e PIN.");
 if(link&&settings.security_manual_linking_enabled!==true)throw new Error("A conexão do Google à sua conta ainda não foi liberada. Seu acesso atual continua disponível.");
 return true;
}
