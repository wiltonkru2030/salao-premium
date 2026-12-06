/** Testes de regressão das máscaras de CPF/CNPJ, telefone, CEP, moeda e login por e-mail. */
import assert from "node:assert/strict";
import { applyInputMask, detectInputMask, formatCpf, formatCnpj, formatPhone, formatSavedPhone, formatInternationalPhone, formatCep, parseBRL } from "./input-masks.js";

const field=(name,placeholder="",mask="")=>({name,id:"",placeholder,dataset:{mask}});

// CPF/e-mail is a shared login field: the presence of a CPF example must not destroy e-mail input.
assert.equal(detectInputMask(field("login","000.000.000-00 ou e-mail")),"");
assert.equal(detectInputMask(field("cpf")),"cpf");
assert.equal(detectInputMask(field("document","000.000.000-00")),"cpf");
assert.equal(detectInputMask(field("document","00.000.000/0000-00")),"cnpj");
assert.equal(detectInputMask(field("amount","","currency")),"currency");

assert.equal(formatCpf("52998224725"),"529.982.247-25");
assert.equal(formatCnpj("11222333000181"),"11.222.333/0001-81");
assert.equal(formatCnpj("12abc34501de35"),"12.ABC.345/01DE-35");
assert.equal(formatPhone("11987654321"),"(11) 98765-4321");
assert.equal(formatSavedPhone("11987654321"),"(11) 98765-4321");
assert.equal(formatSavedPhone("+5511987654321"),"+5511987654321");
assert.equal(formatSavedPhone("123456789012"),"123456789012");
assert.equal(formatCep("12345678"),"12345-678");
assert.equal(parseBRL("R$ 1.234,56"),1234.56);
assert.equal(parseBRL("79,90"),79.9);

// A máscara nunca deve alterar credenciais, campos numéricos ou DDI.
assert.equal(detectInputMask({...field("cpf"),type:"email"}),"");
assert.equal(detectInputMask({...field("phone"),type:"password"}),"");
assert.equal(detectInputMask({...field("amount","","currency"),type:"number"}),"");
assert.equal(detectInputMask(field("phone","","none")),"");
assert.equal(detectInputMask(field("phone","","phone-international")),"phone-international");
assert.equal(formatPhone("+5511987654321"),"(11) 98765-4321");
assert.equal(formatInternationalPhone("+1 (415) 555-2671"),"+14155552671");
assert.equal(formatInternationalPhone("+5567999991234"),"+5567999991234");
const readOnly = {...field("phone"),value:"11987654321",readOnly:true};
const disabled = {...field("cpf"),value:"52998224725",disabled:true};
const editable = {...field("phone"),value:"11987654321"};
applyInputMask(readOnly);
applyInputMask(disabled);
applyInputMask(editable);
assert.equal(readOnly.value,"11987654321");
assert.equal(disabled.value,"52998224725");
assert.equal(editable.value,"(11) 98765-4321");
console.log("Testes de máscaras e conversão BRL concluídos.");

// Pesquisa mista não pode perder nomes, acentos ou números durante a digitação.
assert.equal(detectInputMask({...field("whatsapp-search"),type:"search"}),"");
assert.equal(detectInputMask(field("cpf_busca")),"");
assert.equal(detectInputMask({...field("phone"),getAttribute:name=>name==="role"?"combobox":null}),"");
assert.equal(detectInputMask({...field("phone","", "phone"),type:"search"}),"phone");
const mixedSearch={...field("whatsapp-search"),value:"Maria da Silva"};
applyInputMask(mixedSearch);
assert.equal(mixedSearch.value,"Maria da Silva");
