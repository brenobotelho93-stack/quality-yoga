// Phone helpers for Brazilian numbers (DDD + 8 or 9 digits). Pure functions, safe on server and client.

export const onlyDigits = (raw: string) => raw.replace(/\D/g, "");

/**
 * What a finished value means, as digits: used to validate and to send.
 * - With a leading `+`, a `55` country code is dropped; any other country code is kept (invalid).
 * - Without it, a 12 or 13 digit value starting with `55` loses the `55`.
 * - A 12-digit result starting with `0` loses that trunk `0` (`011 98888-7777`). An 11-digit
 *   `(01) 98888-7777` is left alone, so it stays an invalid DDD.
 */
export function phoneDigitsBR(raw: string): string {
  let d = onlyDigits(raw);
  if (raw.trim().startsWith("+")) {
    if (d.startsWith("55")) d = d.slice(2);
  } else if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  if (d.length === 12 && d.startsWith("0")) d = d.slice(1);
  return d;
}

/** Progressive mask for the first 11 digits it is given: `(11) 98888-7777`. Never strips a country code. */
export function formatPhoneBR(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  // Mobile numbers start with 9 and split 5-4; landlines split 4-4.
  const split = rest.startsWith("9") ? 5 : 4;
  if (rest.length <= split) return `(${ddd}) ${rest}`;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/**
 * The value the input shows after a change event. Typing never reinterprets digits (extra digits
 * are dropped); only a paste/autofill of 12+ digits, or an explicit `+`, is normalised.
 */
export function nextPhoneValue(prev: string, next: string): string {
  if (next.trim().startsWith("+")) return next.replace(/[^+\d\s()-]/g, "").slice(0, 20);
  const added = onlyDigits(next).length - onlyDigits(prev).length;
  if (added > 1 && onlyDigits(next).length >= 12) return formatPhoneBR(phoneDigitsBR(next));
  return formatPhoneBR(next);
}

/** 10 or 11 digits, DDD from 11 to 99; with 11 digits the third one is 9. */
export function isValidPhoneBR(raw: string): boolean {
  const d = phoneDigitsBR(raw);
  if (d.length !== 10 && d.length !== 11) return false;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;
  return d.length === 10 || d[2] === "9";
}

// Checkout validators: CPF, e-mail, card and postal code.

/** Progressive `000.000.000-00` for the first 11 digits. */
export function formatCPF(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean);
  let out = parts.join(".");
  if (d.length > 9) out += `-${d.slice(9)}`;
  return out;
}

/** 11 digits, not all equal, both check digits right. */
export function isValidCPF(s: string): boolean {
  const d = onlyDigits(s);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(d[9]) && check(10) === Number(d[10]);
}

/** One `@`, text on both sides, a dot inside the domain, no spaces, at most 254 characters. */
export function isValidEmail(s: string): boolean {
  if (s.length > 254 || /\s/.test(s)) return false;
  const parts = s.split("@");
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain) return false;
  return domain.includes(".") && !domain.startsWith(".") && !domain.endsWith(".") && !domain.includes("..");
}

/** Groups of 4, at most 19 digits. */
export function formatCardNumber(raw: string): string {
  return (onlyDigits(raw).slice(0, 19).match(/.{1,4}/g) ?? []).join(" ");
}

export function luhn(s: string): boolean {
  const d = onlyDigits(s);
  if (d.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

// Elo and Hipercard first: their ranges overlap the generic Visa/Mastercard prefixes.
const ELO_RANGES: [number, number][] = [
  [401178, 401179], [431274, 431274], [438935, 438935], [451416, 451416], [457393, 457393],
  [457631, 457632], [504175, 504175], [506699, 506778], [509000, 509999], [627780, 627780],
  [636297, 636297], [636368, 636368], [650031, 650033], [650035, 650051], [650405, 650439],
  [650485, 650538], [650541, 650598], [650700, 650718], [650720, 650727], [650901, 650978],
  [651652, 651679], [655000, 655019], [655021, 655058],
];
const HIPERCARD_PREFIXES = ["606282", "384100", "384140", "384160", "637095", "637568", "637599", "637609", "637612"];

export function cardBrand(s: string): "visa" | "master" | "elo" | "amex" | "hipercard" | null {
  const d = onlyDigits(s);
  if (d.length >= 6) {
    const bin = Number(d.slice(0, 6));
    if (HIPERCARD_PREFIXES.includes(d.slice(0, 6))) return "hipercard";
    if (ELO_RANGES.some(([from, to]) => bin >= from && bin <= to)) return "elo";
  }
  if (/^3[47]/.test(d)) return "amex";
  if (/^4/.test(d)) return "visa";
  if (/^5[1-5]/.test(d) || /^(222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)/.test(d)) return "master";
  return null;
}

/** Month 01 to 12 and year as 2 (or 4) digits; valid through the end of that month, at most 20 years ahead. */
export function isValidExpiry(mm: string, yy: string, now: Date): boolean {
  if (!/^\d{1,2}$/.test(mm) || !/^(\d{2}|\d{4})$/.test(yy)) return false;
  const month = Number(mm);
  if (month < 1 || month > 12) return false;
  const year = yy.length === 2 ? 2000 + Number(yy) : Number(yy);
  const index = year * 12 + (month - 1);
  const current = now.getFullYear() * 12 + now.getMonth();
  return index >= current && index <= current + 20 * 12;
}

/** `00000-000` for the first 8 digits. */
export function formatCEP(raw: string): string {
  const d = onlyDigits(raw).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function isValidCEP(s: string): boolean {
  return onlyDigits(s).length === 8;
}
