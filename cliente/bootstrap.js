/** Inicialização da cliente: erro de dependência ou módulo não pode deixar spinner infinito. */
const root=document.querySelector("#cliente-app");
function failure(){
 if(!root)return;
 root.replaceChildren();
 const panel=document.createElement("section");panel.className="client-panel login-panel";
 const title=document.createElement("h1");title.textContent="Não foi possível abrir o App Cliente";
 const message=document.createElement("p");message.textContent="Confira a conexão e tente novamente. Nenhum dado da conta foi apagado.";
 message.setAttribute("role","alert");
 const retry=document.createElement("button");retry.type="button";retry.className="client-button primary";retry.textContent="Tentar novamente";retry.addEventListener("click",()=>location.reload());
 panel.append(title,message,retry);root.append(panel);
}
void import("./app.js").catch(error=>{console.error("Falha ao iniciar App Cliente:",error?.name||"Error");failure();});
