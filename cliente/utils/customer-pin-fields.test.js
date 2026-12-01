/** Testes de formato de entrada; nenhuma credencial real ou chamada de rede. */
import assert from "node:assert/strict";
import {validateCustomerPin,validateAccessPhone,validateCustomerAccess,validateCustomerEnrollment,distributePinDigits} from "./customer-pin-fields.js";
assert.equal(validateCustomerPin("0123"),"0123");
for(const invalid of [1234,"123","12345","12a4","１２３４"," 1234"])assert.throws(()=>validateCustomerPin(invalid));
assert.equal(validateAccessPhone("(67) 99999-1234"),"+5567999991234");
for(const invalid of ["","99999-1234","(67) 3333-4444"])assert.throws(()=>validateAccessPhone(invalid));
assert.deepEqual(validateCustomerAccess({phone:"67999991234",pin:"0123"}),{phone:"+5567999991234",pin:"0123"});
const sample={fullName:"Pessoa QA",phone:"67999991234",birthDate:"2000-02-29",pin:"0123",confirmation:"0123"};
assert.equal(validateCustomerEnrollment(sample).birthDate,"2000-02-29");
assert.throws(()=>validateCustomerEnrollment({...sample,confirmation:"4321"}),/coincidem/);
assert.throws(()=>validateCustomerEnrollment({...sample,birthDate:"2001-02-29"}));
assert.deepEqual(distributePinDigits("0a1239"),["0","1","2","3"]);
assert.deepEqual(distributePinDigits("1234",2),["1","2"]);
console.log("Validação de WhatsApp e PIN aprovada.");
