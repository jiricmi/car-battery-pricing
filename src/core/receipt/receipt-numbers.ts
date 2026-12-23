// Numbers on a Receipt with what they count (docs/spec.md §4): kWh, kW,
// money. A number that may have lost its decimal point is not a number.
import { ID_MARK } from "./evse-id.ts";

/** Look-alike letters inside a decimal number: "27.6S" → "27.65", "1O,5" → "10,5". */
export function fixDigits(text: string): string {
  const decimal = /(?<![A-Za-z\d])[\dOoSlI|B]+[.,][\dOoSlI|B]+(?=[^A-Za-z\d]|$|[Kk]\s?[Ww]|[Ww]h|[Kk][cč¢]|CZK)/g;
  return text.replace(decimal, (number) => {
    if ((number.match(/\d/g) ?? []).length < 2) return number;
    return number.replace(/[Oo]/g, "0").replace(/S/g, "5").replace(/[lI|]/g, "1").replace(/B/g, "8");
  });
}

export type ReceiptNumber = {
  value: number;
  unit: "kWh" | "kW" | "CZK" | "otherCurrency" | "none";
  /** A price per kWh, minute or hour, not an amount. */
  perUnit: "kWh" | "time" | null;
};

/** Not glued to a letter, an ID, a time or another number. */
const NUMBER = /(?<![\p{L}\d.,*+/\-:])(\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)(?![\d:])/gu;

// "K¢", "Kc": misread "Kč".
const CZK = "(?:k[čcćě¢€]|czk)";
const CZK_AFTER = new RegExp(`^\\s*(?:,-\\s*)?${CZK}(?!\\p{L})`, "iu");
/** "CZK 494.95", but not the unit of the number before it ("40,81 Kč 21 %"). */
const CZK_BEFORE = new RegExp(`(?<![\\d-]\\s*)(?<!\\p{L})${CZK}\\s*:?\\s*$`, "iu");
const OTHER_CURRENCY = "(?:[€$£]|zł|eur|usd|gbp|pln|huf|chf|ft)";
const OTHER_AFTER = new RegExp(`^\\s*(?:,-\\s*)?${OTHER_CURRENCY}(?!\\p{L})`, "iu");
const OTHER_BEFORE = new RegExp(`(?<![\\d-]\\s*)(?<!\\p{L})${OTHER_CURRENCY}\\s*:?\\s*$`, "iu");
const KWH_AFTER = /^\s*k\s?w\s?h(?![a-z])/i;
const WH_AFTER = /^\s*wh(?![a-z])/i;
const KW_AFTER = /^\s*kw(?!\s?h|[a-z])/i;
const PER_KWH = /^\s*(\/|za\s|per\s)\s*(1\s*)?k\s?w\s?h/i;
const PER_TIME = /^\s*(\/|za\s|per\s)\s*(1\s*)?(min|h\b|hod)/i;

/** The numbers in a cell's text with their units. */
export function numbersIn(text: string): ReceiptNumber[] {
  return [...text.matchAll(NUMBER)].flatMap((match) => {
    const token = match[0];
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + token.length);
    if (isStrayGroup(before, token) || /(\/|za|per)\s*$/i.test(before) && token === "1") return [];
    const found = (value: number, unit: ReceiptNumber["unit"], perUnit: ReceiptNumber["perUnit"] = null): ReceiptNumber[] =>
      Number.isFinite(value) ? [{ value, unit, perUnit }] : [];

    if (KW_AFTER.test(after)) return found(parseNumber(token), "kW");
    if (KWH_AFTER.test(after)) return found(parseNumber(token), "kWh");
    if (WH_AFTER.test(after)) return found(parseNumber(token) / 1000, "kWh");
    for (const [unit, unitAfter, unitBefore] of [
      ["CZK", CZK_AFTER, CZK_BEFORE],
      ["otherCurrency", OTHER_AFTER, OTHER_BEFORE],
    ] as const) {
      if (!unitAfter.test(after) && !unitBefore.test(before)) continue;
      const rest = after.replace(unitAfter, "");
      return found(parseMoney(token), unit, PER_KWH.test(rest) ? "kWh" : PER_TIME.test(rest) ? "time" : null);
    }
    // A number glued to an unknown letter or a percentage counts something else.
    return /^\s*%|^\p{L}/u.test(after) ? [] : found(parseNumber(token), "none");
  });
}

/**
 * Digits a lost decimal point left behind: "96" of "30 96 kWh", "95" of
 * "40, 95 kWh", "10" of "18,96 10 kWh". So may be a group right after an
 * EVSE ID, whose own last digits may have come apart ("… 2 194,31 Kč").
 */
function isStrayGroup(before: string, token: string): boolean {
  if (/\s/.test(token) && new RegExp(`${ID_MARK}[^\\p{L}\\d]*$`, "u").test(before)) return true;
  const previous = /(?<![\p{L}\d.,*+/\-:])\d+([.,]\d+)?[.,]?\s+$/u.exec(before);
  if (!previous) return false;
  const previousIsWhole = previous[1] === undefined && !/[.,]\s+$/.test(previous[0]);
  return previousIsWhole || !/[.,]/.test(token);
}

/** The last separator is the decimal one, the others must group thousands. */
function parseNumber(token: string): number {
  const digits = token.replace(/\s/g, "");
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  if (last < 0) return Number(digits);
  const whole = digits.slice(0, last);
  const groups = whole.split(/[.,]/);
  const thousands = !whole.includes(digits.charAt(last)) && groups.slice(1).every((group) => group.length === 3);
  return thousands ? Number(`${groups.join("")}.${digits.slice(last + 1)}`) : NaN;
}

/** Money has no thousandths: "1.500" is 1500. */
function parseMoney(token: string): number {
  return /^\d{1,3}[.,]\d{3}$/.test(token) ? Number(token.replace(/[.,]/, "")) : parseNumber(token);
}
