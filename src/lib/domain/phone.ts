/**
 * Normalises phone numbers to E.164-style strings for duplicate comparison. Defaults to India (+91).
 * Returns null when the input cannot be a valid number.
 */
export function normalizePhone(raw: string | null | undefined, defaultCountryCode = "91"): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (!hasPlus) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (digits.length === 11 && digits.startsWith("0")) digits = defaultCountryCode + digits.slice(1);
    else if (digits.length === 10) digits = defaultCountryCode + digits;
  }

  if (digits.length < 8 || digits.length > 15) return null;
  if (digits.startsWith("91") && digits.length === 12 && !/^[6-9]/.test(digits.slice(2))) return null;
  if (digits.startsWith("91") && digits.length !== 12) return null;
  return `+${digits}`;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  return value.length > 0 ? value : null;
}
