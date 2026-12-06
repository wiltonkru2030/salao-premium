/** Testes de precisão monetária e validação dos itens. */
import assert from "node:assert/strict";
import {calculateComandaItemTotal as total,summarizeComandaPayments} from "./comanda-money.js";
assert.equal(total(3,0.1),0.3);
assert.equal(total(3,19.99,0.01),59.96);
assert.throws(()=>total(1,10,11));
assert.throws(()=>total(1,0.001));
assert.throws(()=>total(0,10));
console.log("Testes monetários da Comanda: OK.");

assert.deepEqual(summarizeComandaPayments(0.3,[{status:"confirmed",amount:0.1},{status:"confirmed",amount:0.2}]),{paid:0.3,balance:0,overpaid:false});
assert.deepEqual(summarizeComandaPayments("100.00",[{status:"confirmed",amount:"25.00"},{status:"refunded",amount:50}]),{paid:25,balance:75,overpaid:false});
assert.equal(summarizeComandaPayments(10,[{status:"confirmed",amount:11}]).overpaid,true);
assert.throws(()=>summarizeComandaPayments(100,[{status:"confirmed",amount:null}]));
