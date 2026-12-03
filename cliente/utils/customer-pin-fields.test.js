/** PIN de seis dígitos, legado e regras de colagem. */
import assert from "node:assert/strict";
import {validateCustomerPin,validateAccessPhone,validateCustomerAccess,validateCustomerEnrollment,distributePinDigits} from "./customer-pin-fields.js";
assert.equal(validateCustomerPin("028493"),"028493");
assert.equal(validateCustomerPin("0123",{legacy:true}),"0123");
for(const invalid of [123456,"123","1234","12345","12a456","１２３４５６"," 123456"])assert.throws(()=>validateCustomerPin(invalid));
for(const weak of ["123456","654321","000000","111111","121212","012345"])assert.throws(()=>validateCustomerPin(weak,{newPin:true}));
assert.equal(validateAccessPhone("(67) 99999-1234"),"+5567999991234");
for(const invalid of ["","99999-1234","(67) 3333-4444"])assert.throws(()=>validateAccessPhone(invalid));
assert.deepEqual(validateCustomerAccess({phone:"67999991234",pin:"0123"}),{phone:"+5567999991234",pin:"0123"});
const sample={fullName:"Pessoa QA",phone:"67999991234",birthDate:"2000-02-29",pin:"028493",confirmation:"028493"};
assert.equal(validateCustomerEnrollment(sample).birthDate,"2000-02-29");
assert.throws(()=>validateCustomerEnrollment({...sample,confirmation:"384926"}),/coincidem/);
assert.throws(()=>validateCustomerEnrollment({...sample,birthDate:"2001-02-29"}));
assert.throws(()=>validateCustomerEnrollment({...sample,pin:"0123",confirmation:"0123"}));
assert.deepEqual(distributePinDigits("0a123987"),["0","1","2","3","9","8"]);
assert.deepEqual(distributePinDigits("1234",2,4),["1","2"]);
console.log("Validação de WhatsApp e PIN de seis dígitos aprovada.");
