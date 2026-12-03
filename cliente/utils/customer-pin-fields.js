/** Validação dos formulários de entrada, sem rede ou persistência. */
import {normalizeCustomerPhone,validateGlobalCustomerProfile} from "../customer-profile-utils.js";
export const CUSTOMER_PIN_LENGTH=4;
const weak=new Set(["0123","1234","2345","3456","4567","5678","6789","7890","9876","8765","7654","6543","5432","4321","3210","1212","1010","1122","123456","654321","012345","987654","111222","123123","121212","112233","010101","000123"]);
/** PIN novo: quatro algarismos; seis são aceitos apenas no login legado. */
export function validateCustomerPin(value,{legacy=false,newPin=false}={}){
 if(typeof value!=="string"||!(legacy?/^(?:[0-9]{4}|[0-9]{6})$/:/^[0-9]{4}$/).test(value))throw new Error(legacy?"Digite os quatro dígitos do PIN ou os seis do PIN anterior.":"Digite os quatro dígitos do PIN.");
 if(newPin&&(/^([0-9])\1{3}$/.test(value)||weak.has(value)))throw new Error("Escolha um PIN menos previsível, sem sequências óbvias ou números repetidos.");
 return value;
}
export function validateAccessPhone(value){
 const phone=normalizeCustomerPhone(value);
 if(!phone||!/^\+55[1-9]\d9\d{8}$/.test(phone))throw new Error("Informe um WhatsApp válido com DDD.");
 return phone;
}
export function validateCustomerAccess({phone,pin}={},options={legacy:true}){
 return {phone:validateAccessPhone(phone),pin:validateCustomerPin(pin,options)};
}
export function validateCustomerEnrollment({fullName,phone,birthDate,pin,confirmation}={}){
 const access=validateCustomerAccess({phone,pin},{newPin:true});
 if(validateCustomerPin(confirmation)!==access.pin)throw new Error("Os PINs não coincidem.");
 const profile=validateGlobalCustomerProfile({fullName,phone:access.phone,birthDate,requireRegistration:true});
 return {fullName:profile.fullName,phone:access.phone,birthDate:profile.birthDate,pin:access.pin};
}
export function distributePinDigits(value,start=0,length=CUSTOMER_PIN_LENGTH){
 const count=length===4?4:6;
 const position=Math.max(0,Math.min(count-1,Number.isInteger(start)?start:0));
 return String(value??"").replace(/[^0-9]/g,"").slice(0,count-position).split("");
}
