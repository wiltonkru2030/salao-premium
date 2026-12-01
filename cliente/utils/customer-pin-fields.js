/** Validação dos formulários de entrada da cliente, sem rede ou persistência. */
import {normalizeCustomerPhone,validateGlobalCustomerProfile} from "../customer-profile-utils.js";

/** Mantém zeros iniciais e aceita exclusivamente quatro algarismos ASCII. */
export function validateCustomerPin(value){
 if(typeof value!=="string"||!/^\d{4}$/.test(value))throw new Error("Digite os quatro dígitos do PIN.");
 return value;
}

/** WhatsApp brasileiro com DDD: somente contato; não comprova identidade. */
export function validateAccessPhone(value){
 const phone=normalizeCustomerPhone(value);
 if(!phone||!/^\+55[1-9]\d9\d{8}$/.test(phone))throw new Error("Informe um WhatsApp válido com DDD.");
 return phone;
}

/** Normaliza os dados do formulário de entrada. Nunca cria ou valida uma sessão. */
export function validateCustomerAccess({phone,pin}={}){
 return {phone:validateAccessPhone(phone),pin:validateCustomerPin(pin)};
}

/** Valida cadastro; não vincula perfil existente nem marca o contato como confirmado. */
export function validateCustomerEnrollment({fullName,phone,birthDate,pin,confirmation}={}){
 const access=validateCustomerAccess({phone,pin});
 if(validateCustomerPin(confirmation)!==access.pin)throw new Error("Os PINs não coincidem.");
 const profile=validateGlobalCustomerProfile({fullName,phone:access.phone,birthDate,requireRegistration:true});
 return {fullName:profile.fullName,phone:access.phone,birthDate:profile.birthDate,pin:access.pin};
}

/** Regras de interação para quatro campos, sem persistir valores. */
export function distributePinDigits(value,start=0){
 const position=Math.max(0,Math.min(3,Number.isInteger(start)?start:0));
 return String(value??"").replace(/[^0-9]/g,"").slice(0,4-position).split("");
}
