/** Controla apenas a interface OTP. O servidor continua sendo autoridade de limites e validade.
 * Não armazena telefone, código ou desafio fora da memória da página.
 * Contagem usa prazo absoluto, inclusive após suspensão da aba.
 */
import {validateAccessPhone} from "../utils/customer-pin-fields.js";
export const otpSeconds=(deadline,now)=>Math.max(0,Math.ceil((deadline-now)/1000));
export const otpClock=s=>String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
export function createOtpController(root,{now=Date.now}={}){
 const cooldowns=new Map(),states=new WeakMap();let timer;
 const recoveryProof=form=>form.elements.proof?.value.trim()||"";
 const number=form=>{try{return validateAccessPhone(form.elements.phone.value);}catch{return "";}};
 function refresh(){
  clearTimeout(timer);const time=now();
  for(const [phone,until] of cooldowns)if(until<=time)cooldowns.delete(phone);
  let active=false;
  for(const form of root.querySelectorAll("form:has([data-otp-panel])")){
   const phone=number(form),proof=recoveryProof(form);let state=states.get(form);
   // Trocar o telefone ou a chave invalida o desafio local, inclusive se voltar ao número anterior.
   if(state&&!state.sending&&(state.phone!==phone||state.proof!==proof)){states.delete(form);state=undefined;}
   const button=form.querySelector("[data-otp-send]"),remaining=otpSeconds(cooldowns.get(phone)||0,time);
   const valid=!!state&&state.phone===phone&&state.proof===proof&&state.expires>time&&!state.sending;
   if(!valid&&!state?.sending){form.elements.challenge.value="";form.elements.code.value="";}
   form.querySelector("[data-otp-code-group]").hidden=!valid;
   form.querySelector("[data-otp-protected]").hidden=!valid;
   button.disabled=!!state?.sending||remaining>0;
   button.textContent=state?.sending?"Enviando código…":remaining>0?"Reenviar em "+otpClock(remaining):valid?"Reenviar código":"Enviar código pelo WhatsApp";
   if(valid){const seconds=otpSeconds(state.expires,time),validity=form.querySelector("[data-otp-validity]");validity.textContent="Válido por "+otpClock(seconds);validity.dataset.expiring=String(seconds<=60);}
   const wait=form.querySelector("[data-otp-wait]");
   if(wait){wait.hidden=!remaining;wait.dataset.waitKind=remaining>60?"limit":"cooldown";wait.textContent=remaining>60?"Limite temporário de envios. Novo código disponível em "+otpClock(remaining)+".":"Aguarde "+otpClock(remaining)+" para solicitar outro código.";}
   const expired=form.querySelector("[data-otp-expired]");if(expired)expired.hidden=!(state&&!state.sending&&state.expires<=time);
   if(remaining||valid||state?.sending)active=true;
  }
  if(active)timer=setTimeout(refresh,250);
 }
 async function send(form,purpose,transport){
  const phone=validateAccessPhone(form.elements.phone.value),proof=recoveryProof(form);
  if(otpSeconds(cooldowns.get(phone)||0,now())>0||states.get(form)?.sending)return;
  const previous=states.get(form);
  states.set(form,{phone,proof,sending:true,expires:0});form.elements.phone.readOnly=true;if(form.elements.proof)form.elements.proof.readOnly=true;refresh();
  try{
   const result=await transport(phone,proof);
   if(!result?.challenge)throw new Error("Não foi possível solicitar o código.");
   cooldowns.set(phone,now()+Math.min(3600,Math.max(60,Number(result.retryAfter)||60))*1000);
   if(!form.isConnected||number(form)!==phone||recoveryProof(form)!==proof){states.delete(form);return result;}
   form.elements.challenge.value=result.challenge;form.elements.code.value="";
   states.set(form,{phone,proof,sending:false,expires:now()+Math.min(600,Math.max(1,Number(result.expiresIn)||600))*1000});
   return result;
  }catch(error){
   if(!error?.invalidatesChallenge&&previous&&previous.phone===phone&&previous.proof===proof&&number(form)===phone&&recoveryProof(form)===proof&&previous.expires>now())states.set(form,previous);else states.delete(form);
   // Não reiniciar com 60s se o servidor informou bloqueio maior.
   if(error?.retryAfter>0)cooldowns.set(phone,now()+Math.min(3600,Math.ceil(error.retryAfter))*1000);
   else if(error?.code==="PIN_RATE_LIMIT")cooldowns.set(phone,now()+60000);
   throw error;
  }finally{form.elements.phone.readOnly=false;if(form.elements.proof)form.elements.proof.readOnly=false;refresh();}
 }
 const input=e=>{if(["phone","proof"].includes(e.target.name)&&e.target.closest("form:has([data-otp-panel])"))refresh();};
 root.addEventListener("input",input);
 const observer=new MutationObserver(records=>{if(records.some(r=>r.type==="childList"&&[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.("form,.customer-entry")||n.querySelector?.("[data-otp-panel]")))))refresh();});
 observer.observe(root,{childList:true,subtree:true});
 return {send,refresh,destroy(){clearTimeout(timer);observer.disconnect();root.removeEventListener("input",input);}};
}
