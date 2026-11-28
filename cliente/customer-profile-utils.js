import { formatPhone, formatInternationalPhone } from "../src/utils/input-masks.js";
/**
 * Valida dados do perfil global da cliente sem acessar rede ou autenticação.
 * Telefone é apenas dado de contato: esta função nunca o marca como verificado.
 */

const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeGlobalCustomerName(value) {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) {
    throw new Error("Informe seu nome (de 2 a 120 caracteres).");
  }
  return name;
}

/**
 * Normaliza um telefone para E.164.
 * Números nacionais brasileiros sem DDI recebem +55; números internacionais
 * devem informar o DDI. A saída não representa verificação de posse.
 */
export function normalizeCustomerPhone(value, defaultCountryCode = "55") {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!/^\+?(?:\d|\()[\d\s().-]*$/.test(raw)) {
    throw new Error("Confira o telefone informado.");
  }

  const digits = raw.replace(/\D/g, "");
  let international;
  if (raw.startsWith("+")) {
    international = `+${digits}`;
  } else if (defaultCountryCode === "55" && (digits.length === 10 || digits.length === 11)) {
    international = `+55${digits}`;
  } else if (digits.length >= 8 && digits.length <= 15) {
    international = `+${digits}`;
  } else {
    throw new Error("Informe o telefone com DDD e código do país quando necessário.");
  }

  if (!E164_PATTERN.test(international)) {
    throw new Error("O telefone precisa estar no formato internacional válido.");
  }
  return international;
}

export function normalizeTenantSlug(value) {
  const slug = String(value ?? "").trim().toLowerCase();
  if (slug.length > 80 || !SLUG_PATTERN.test(slug)) {
    throw new Error("O link do salão é inválido. Confira o endereço e tente novamente.");
  }
  return slug;
}

/**
 * Monta perfil global. E-mail e telefone são contatos, não credenciais.
 * phone_verified_at não pode ser definido por dados enviados pelo cliente.
 */
export function validateGlobalCustomerProfile({ fullName, phone = null, email = null, avatarUrl = null, birthDate = null, requireRegistration = false } = {}) {
  const normalizedEmail = email == null || String(email).trim() === ""
    ? null
    : String(email).trim().toLowerCase();
  if (normalizedEmail && (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))) {
    throw new Error("Confira o e-mail informado.");
  }

  let normalizedAvatar = null;
  if (avatarUrl != null && String(avatarUrl).trim() !== "") {
    try {
      const parsed = new URL(String(avatarUrl));
      if (parsed.protocol !== "https:") throw new Error("invalid");
      normalizedAvatar = parsed.toString();
    } catch {
      throw new Error("A foto precisa ter um endereço HTTPS válido.");
    }
  }

  const phoneE164=normalizeCustomerPhone(phone),date=normalizeCustomerBirthDate(birthDate);
  if(requireRegistration&&(!phoneE164||(!String(phone).trim().startsWith("+")&&![10,11].includes(String(phone).replace(/\D/g,"").length))||(phoneE164.startsWith("+55")&&!/^\+55[1-9][0-9][0-9]{8,9}$/.test(phoneE164))))throw new Error("Informe seu WhatsApp com DDD.");
  if(requireRegistration&&normalizeGlobalCustomerName(fullName).toLowerCase()==="cliente")throw new Error("Informe seu nome completo.");
  if(requireRegistration&&!date)throw new Error("Informe sua data de nascimento.");
  return {
    fullName: normalizeGlobalCustomerName(fullName),
    phoneE164,
    birthDate:date,
    email: normalizedEmail,
    avatarUrl: normalizedAvatar
  };
}


/**
 * Formata telefone brasileiro durante a digitação, sem armazenar pontuação.
 * @param {string} value Valor digitado.
 * @returns {string} Telefone visual com DDD, limitado a onze dígitos.
 */
export function formatCustomerPhoneInput(value) {
  return formatInternationalPhone(value);
}

/**
 * Apresenta um telefone E.164 em máscara brasileira quando o DDI for +55.
 * @param {string|null} value Telefone armazenado.
 * @returns {string} Telefone pronto para exibição.
 */
export function formatCustomerPhoneDisplay(value) {
  if (!value) return "";
  const normalized = String(value);
  return normalized.startsWith("+55")
    ? formatPhone(normalized)
    : normalized;
}

/** Data civil ISO, sem conversão de fuso do aniversário. Rejeita datas impossíveis ou futuras. */
export function normalizeCustomerBirthDate(value,now=new Date()){
 const raw=String(value??"").trim();if(!raw)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||raw<"1900-01-01"||raw>customerToday(now))throw new Error("Confira a data de nascimento.");
 const date=new Date(raw+"T00:00:00Z");if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==raw)throw new Error("Confira a data de nascimento.");
 return raw;
}
/** Data local para o seletor de nascimento, sem alterar data civil armazenada. */
export function customerToday(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");}
/** Cadastro incompleto não identifica nem vincula um registro de outro salão. */
export function isCustomerRegistrationComplete(profile){
 if(!profile||!profile.fullName||profile.fullName.trim().toLowerCase()==="cliente"||!profile.phone||!profile.birthDate)return false;
 try{return !!validateGlobalCustomerProfile({fullName:profile.fullName,phone:profile.phone,birthDate:profile.birthDate,requireRegistration:true});}catch{return false;}
}
