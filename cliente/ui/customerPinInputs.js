/** Campos de PIN reutilizáveis, sem persistência. */
import {distributePinDigits,validateCustomerPin} from "../utils/customer-pin-fields.js";

/** Cria quatro campos acessíveis, com teclado numérico e ocultação dos números. */
export function renderPinInputs(kind="pin"){
 if(!["pin","confirmation"].includes(kind))throw new Error("Campo de PIN inválido.");
 const label=kind==="pin"?"PIN":"Confirmação do PIN";
 return '<div class="customer-pin-slots" data-pin-group="'+kind+'" role="group" aria-label="'+label+'">'+Array.from({length:4},(_,i)=>'<input class="customer-pin-slot" type="password" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="1" pattern="[0-9]" required aria-label="'+label+' — dígito '+(i+1)+'" data-pin-index="'+i+'">').join("")+'</div>';
}

/** Lê os quatro campos apenas quando o formulário for submetido. */
export function readPinInputs(form,kind){
 if(!["pin","confirmation"].includes(kind))throw new Error("Campo de PIN inválido.");
 const group=form.querySelector('[data-pin-group="'+kind+'"]');
 const fields=Array.from(group?.querySelectorAll("input")||[]);
 if(fields.length!==4||fields.some(field=>!(/^[0-9]$/).test(field.value)))return validateCustomerPin("");
 return validateCustomerPin(fields.map(field=>field.value).join(""));
}

/** Eventos delegados: avanço, colagem e retorno, sem guardar PIN fora dos inputs. */
export function bindPinInputs(root){
 const fieldsFor=target=>{const group=target?.closest?.("[data-pin-group]");return group?Array.from(group.querySelectorAll("input[data-pin-index]")):[];};
 const fill=(target,value)=>{
  const fields=fieldsFor(target),index=fields.indexOf(target);if(index<0)return;
  const digits=distributePinDigits(value,index);
  if(!digits.length){target.value="";return;}
  digits.forEach((digit,i)=>{fields[index+i].value=digit;});
  const next=fields[Math.min(index+digits.length,3)];next.focus();next.select();
 };
 const input=e=>{if(e.target?.matches?.("input[data-pin-index]")&&!e.isComposing)fill(e.target,e.target.value);};
 const paste=e=>{if(!e.target?.matches?.("input[data-pin-index]"))return;e.preventDefault();fill(e.target,e.clipboardData?.getData("text")||"");};
 const key=e=>{if(e.key!=="Backspace"||e.target?.value)return;const fields=fieldsFor(e.target),i=fields.indexOf(e.target);if(i>0){e.preventDefault();fields[i-1].value="";fields[i-1].focus();}};
 root.addEventListener("input",input);root.addEventListener("paste",paste);root.addEventListener("keydown",key);
 return ()=>{root.removeEventListener("input",input);root.removeEventListener("paste",paste);root.removeEventListener("keydown",key);};
}
