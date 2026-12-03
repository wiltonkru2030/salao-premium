/** Campos de PIN reutilizáveis, sem persistência. */
import {distributePinDigits,validateCustomerPin,CUSTOMER_PIN_LENGTH} from "../utils/customer-pin-fields.js";

/** Cria quatro campos (ou seis no login de compatibilidade) acessíveis, com teclado numérico e ocultação dos números. */
export function renderPinInputs(kind="pin",{allowLegacy=false}={}){
 if(!["pin","confirmation"].includes(kind))throw new Error("Campo de PIN inválido.");
 const label=kind==="pin"?"PIN":"Confirmação do PIN";
 return '<div class="customer-pin-slots" data-pin-group="'+kind+'" data-legacy="false" role="group" aria-label="'+label+'">'+Array.from({length:allowLegacy?6:CUSTOMER_PIN_LENGTH},(_,i)=>'<input class="customer-pin-slot" type="password" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="1" pattern="[0-9]" '+(i>=CUSTOMER_PIN_LENGTH?'hidden disabled':'required')+' aria-label="'+label+' — dígito '+(i+1)+'" data-pin-index="'+i+'">').join("")+'</div>';
}

/** Lê os campos ativos apenas quando o formulário for submetido. */
export function readPinInputs(form,kind){
 if(!["pin","confirmation"].includes(kind))throw new Error("Campo de PIN inválido.");
 const group=form.querySelector('[data-pin-group="'+kind+'"]');
 const fields=Array.from(group?.querySelectorAll("input:not(:disabled)")||[]);
 if(![4,6].includes(fields.length)||fields.some(field=>!(/^[0-9]$/).test(field.value)))return validateCustomerPin("",{legacy:fields.length===6});
 return validateCustomerPin(fields.map(field=>field.value).join(""),{legacy:fields.length===6});
}

/** Eventos delegados: avanço, colagem e retorno, sem guardar PIN fora dos inputs. */
export function bindPinInputs(root){
 const fieldsFor=target=>{const group=target?.closest?.("[data-pin-group]");return group?Array.from(group.querySelectorAll("input[data-pin-index]:not(:disabled)")):[];};
 const fill=(target,value)=>{
  const fields=fieldsFor(target),index=fields.indexOf(target);if(index<0)return;
  const digits=distributePinDigits(value,index,fields.length);
  if(!digits.length){target.value="";return;}
  digits.forEach((digit,i)=>{fields[index+i].value=digit;});
  const next=fields[Math.min(index+digits.length,fields.length-1)];next.focus();next.select();
 };
 const input=e=>{if(e.target?.matches?.("input[data-pin-index]")&&!e.isComposing)fill(e.target,e.target.value);};
 const paste=e=>{if(!e.target?.matches?.("input[data-pin-index]"))return;e.preventDefault();fill(e.target,e.clipboardData?.getData("text")||"");};
 const key=e=>{if(e.key!=="Backspace"||e.target?.value)return;const fields=fieldsFor(e.target),i=fields.indexOf(e.target);if(i>0){e.preventDefault();fields[i-1].value="";fields[i-1].focus();}};
 // Compatibilidade explícita: somente formulário de login oferece PIN antigo.
 const change=e=>{
  if(!e.target?.matches?.("[data-pin-legacy]"))return;
  const group=e.target.closest("form")?.querySelector('[data-pin-group="pin"]');if(!group)return;
  const legacy=e.target.checked;group.dataset.legacy=String(legacy);const label=e.target.closest('form')?.querySelector('[data-pin-login-label]');if(label)label.textContent=legacy?'PIN de 6 dígitos':'PIN de 4 dígitos';
  group.querySelectorAll("input").forEach((field,i)=>{field.value="";field.disabled=!legacy&&i>=4;field.hidden=field.disabled;field.required=!field.disabled;});
  group.querySelector("input")?.focus();
 };
 root.addEventListener("change",change);
 root.addEventListener("input",input);root.addEventListener("paste",paste);root.addEventListener("keydown",key);
 return ()=>{root.removeEventListener("change",change);root.removeEventListener("input",input);root.removeEventListener("paste",paste);root.removeEventListener("keydown",key);};
}
