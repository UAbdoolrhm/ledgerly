/**
 * Phone numbers (PRD §5.7) — mirrors backend/app/utils/phone.py.
 *
 * Stored form is E.164 (`+2348031234567`). Local Nigerian input
 * (`0803 123 4567`, `8031234567`) uses +234; international numbers need
 * `+` or `00`. The server is authoritative; this copy gives instant
 * feedback in forms and builds call/WhatsApp links.
 */

export const DEFAULT_COUNTRY_CODE = "234";

const SEPARATORS = /[\s\-().]/g;

/** E.164 form, `null` for blank input, `undefined` when it cannot be a phone number. */
export function toE164(raw: string | null | undefined, countryCode = DEFAULT_COUNTRY_CODE): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  const value = raw.trim().replace(SEPARATORS, "");
  if (!value) return null;

  let digits: string;
  if (value.startsWith("+")) digits = value.slice(1);
  else if (value.startsWith("00")) digits = value.slice(2);
  else if (value.startsWith(countryCode) && value.length > 10) digits = value;
  else if (value.startsWith("0")) digits = countryCode + value.slice(1);
  else digits = countryCode + value;

  if (!/^\d+$/.test(digits) || digits.startsWith("0")) return undefined;
  if (digits.length < 8 || digits.length > 15) return undefined;
  if (digits.startsWith("234") && digits.length !== 12 && digits.length !== 13) return undefined;
  return `+${digits}`;
}

export function isValidPhone(raw: string | null | undefined): boolean {
  return toE164(raw) !== undefined;
}

/** Readable display: Nigerian numbers in local form (0803 123 4567), others as stored. */
export function formatPhone(raw: string | null | undefined): string {
  const e164 = toE164(raw);
  if (!e164) return raw ?? "";
  if (e164.startsWith("+234") && e164.length === 14) {
    const national = `0${e164.slice(4)}`;
    return `${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}`;
  }
  return e164;
}

/** wa.me link (user-initiated only, PRD §10.1): E.164 digits without "+". */
export function whatsappLink(phone: string | null | undefined, message = ""): string {
  const e164 = toE164(phone);
  if (!e164) return "";
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${e164.slice(1)}${text}`;
}

export function telLink(phone: string | null | undefined): string {
  const e164 = toE164(phone);
  return e164 ? `tel:${e164}` : "";
}
