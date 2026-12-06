/** Feedback visual único. Mensagens externas são sempre texto, nunca HTML. */
export function customerMessage(error,action=""){
 const raw=typeof error==="string"?error:String(error?.message||"");
 // Erros OAuth conhecidos não devem chegar em inglês nem revelar configuração interna.
 if(/unsupported provider|missing oauth secret|provider is not enabled|provider.*not configured/i.test(raw))return "O acesso com Google ainda não está disponível. Entre com WhatsApp e PIN ou tente novamente mais tarde.";
 if(/redirect_uri_mismatch|redirect.*not allowed|invalid redirect|invalid_grant|flow state.*not found|pkce.*verifier/i.test(raw))return "Não foi possível concluir o acesso com Google. Volte ao aplicativo e inicie novamente.";
 if(/access_denied|user cancelled|user canceled|oauth.*cancel/i.test(raw))return "A conexão com Google foi cancelada. Você pode tentar novamente ou usar outra forma de acesso.";
 if(/fetch failed|failed to fetch|networkerror|network request|load failed|conexão indisponível/i.test(raw))return "Não foi possível conectar. Confira sua internet e tente novamente.";
 if(/JWT|PGRST|SQLSTATE|permission denied|violates |duplicate key|internal server error|\b(?:postgres|supabase)\b|<html|https?:\/\/|invalid input syntax|database error/i.test(raw))return "O serviço está temporariamente indisponível. Tente novamente.";
 if(!raw||raw.length>240||/^[a-z_]+$/i.test(raw))return "Não foi possível concluir esta ação. Tente novamente.";
 if(raw==="Não foi possível acessar a conta. Confira os dados ou recupere seu acesso."){
  if(action==="customer-pin-enroll")return "Confira seus dados e o código mais recente. Se o código já foi usado, solicite outro.";
  if(action==="customer-pin-recover")return "Não foi possível redefinir o PIN. Confira o código ou a chave de recuperação.";
  if(action==="customer-pin-login")return "Não foi possível entrar. Confira seu WhatsApp e PIN. Se necessário, toque em Esqueci meu PIN.";
 }
 return raw;
}
export function paintCustomerNotice(region,message,type="info",{reveal=false}={}){
 if(!region)return;
 const kind=["error","success","warning","info"].includes(type)?type:"info";
 region.replaceChildren();region.className="client-alert "+kind;region.hidden=!message;
 region.setAttribute("role",kind==="error"?"alert":"status");
 if(!message)return;
 const doc=region.ownerDocument,heading=doc.createElement("strong"),body=doc.createElement("span");
 heading.textContent={error:"Confira para continuar",success:"Tudo certo",warning:"Atenção",info:"Informação"}[kind];
 body.textContent=message;region.append(heading,body);
 if(reveal){region.tabIndex=-1;region.focus({preventScroll:true});region.scrollIntoView({block:"nearest",behavior:"auto"});}
}
export function beginCustomerAction(button,action){
 const label=({"customer-pin-login":"Entrando…","customer-pin-enroll":"Criando cadastro…","customer-pin-recover":"Redefinindo PIN…","save-profile":"Salvando…","google":"Conectando…"})[action];
 if(!button||!label)return ()=>{};
 const content=[...button.childNodes];button.setAttribute("aria-busy","true");button.textContent=label;
 return ()=>{button.removeAttribute("aria-busy");button.replaceChildren(...content);};
}
