/** Controla apenas a interface OTP. O servidor continua sendo autoridade de limites e validade.
 * Não armazena telefone, código ou desafio fora da memória da página.
 * Contagem usa prazo absoluto, inclusive após suspensão da aba.
 */
import {validateAccessPhone} from "../utils/customer-pin-fields.js";
export const otpSeconds=(deadline,now)=>Math.max(0,Math.ceil((deadline-now)/1000));
export const otpClock=s=>String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");
export function createOtpController(root,{now=Date.now}={}){
 const cooldowns=new Map(),states=new WeakMap();let timer;
 const number=form=>{try{return validateAccessPhone(form.elements.phone.value);}catch{return "";}};
 function refresh(){
  clearTimeout(timer);const time=now();
  for(const [phone,until] of cooldowns)if(until<=time)cooldowns.delete(phone);
  let active=false;
  for(const form of root.querySelectorAll("form:has([data-otp-panel])")){
   const phone=number(form);let state=states.get(form);
   // Trocar o telefone invalida o desafio local, inclusive se voltar ao número anterior.
   if(state&&!state.sending&&state.phone!==phone){states.delete(form);state=undefined;}
   const button=form.querySelector("[data-otp-send]"),remaining=otpSeconds(cooldowns.get(phone)||0,time);
   const valid=!!state&&state.phone===phone&&state.expires>time&&!state.sending;
   if(!valid&&!state?.sending){form.elements.challenge.value="";form.elements.code.value="";}
   form.querySelector("[data-otp-code-group]").hidden=!valid;
   form.querySelector("[data-otp-protected]").hidden=!valid;
   button.disabled=!!state?.sending||remaining>0;
   button.textContent=state?.sending?"Enviando código…":remaining>0?"Reenviar em "+otpClock(remaining):valid?"Reenviar código":"Enviar código pelo WhatsApp";
   if(valid)form.querySelector("[data-otp-validity]").textContent="Válido por "+otpClock(otpSeconds(state.expires,time));
   if(remaining||valid||state?.sending)active=true;
  }
  if(active)timer=setTimeout(refresh,250);
 }
 async function send(form,purpose,transport){
  const phone=validateAccessPhone(form.elements.phone.value);
  if(otpSeconds(cooldowns.get(phone)||0,now())>0||states.get(form)?.sending)return;
  const previous=states.get(form);
  states.set(form,{phone,sending:true,expires:0});form.elements.phone.readOnly=true;refresh();
  try{
   const result=await transport(phone);
   if(!result?.challenge)throw new Error("Não foi possível solicitar o código.");
   if(!form.isConnected)return;
   form.elements.challenge.value=result.challenge;form.elements.code.value="";
   states.set(form,{phone,sending:false,expires:now()+Math.min(600,Math.max(1,Number(result.expiresIn)||600))*1000});
   cooldowns.set(phone,now()+60000);
  }catch(error){
   if(previous&&previous.phone===phone&&previous.expires>now())states.set(form,previous);else states.delete(form);
   if(/Aguarde|Muitas tentativas/i.test(error?.message||""))cooldowns.set(phone,now()+60000);
   throw error;
  }finally{form.elements.phone.readOnly=false;refresh();}
 }
 const input=e=>{if(e.target.name==="phone"&&e.target.closest("form:has([data-otp-panel])"))refresh();};
 root.addEventListener("input",input);
 const observer=new MutationObserver(records=>{if(records.some(r=>r.type==="childList"&&[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.("form,.customer-entry")||n.querySelector?.("[data-otp-panel]")))))refresh();});
 observer.observe(root,{childList:true,subtree:true});
 return {send,refresh,destroy(){clearTimeout(timer);observer.disconnect();root.removeEventListener("input",input);}};
}
