// Parsing of raw form strings. Screens pass what the user typed straight to
// the core; whether it is a valid number is decided here.

/** Optional sign, digits, optionally a decimal comma or dot followed by digits. */
const DECIMAL = /^[+-]?\d+(?:[.,]\d+)?$/;

/**
 * Reads a number typed with a decimal comma or a dot ("4,03", "4.03").
 * Returns `null` for anything else, including an empty field.
 */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim();
  if (!DECIMAL.test(text)) return null;
  return Number(text.replace(",", "."));
}

/** Number of digits after the decimal separator of a valid `parseDecimal` input. */
export function decimalPlaces(raw: string): number {
  const match = /[.,](\d+)$/.exec(raw.trim());
  return match?.[1]?.length ?? 0;
}

/** Nothing typed, or only spaces. */
export function isBlank(raw: string): boolean {
  return raw.trim() === "";
}
