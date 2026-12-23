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
  /** Counted per something, so not a total: "7,90 Kč/kWh", "99 Kč/měsíc", "18,5 kWh/100 km". */
  perUnit: "kWh" | "other" | null;
  /** The text before it, from the previous number and its unit on. */
  label: string;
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
/** "Kč s DPH/kWh" */
const WITH_VAT = String.raw`\s*(?:\(?\s*(?:s|bez|v[cč]\.?|v[cč]etn[eě]|incl\.?|excl\.?|with|without)\s+(?:dph|vat)\s*\)?)?\s*`;
/** Also with the slash or the last "h" lost, but not "Kč 4,00 kWh". */
const PER_KWH = new RegExp(String.raw`^${WITH_VAT}(?:(?:[/|]|za\s|per\s|na\s)\s*(?:1\s*)?k\s?w(?:\s?h)?|k\s?w\s?h)(?!\p{L})`, "iu");
const PER_OTHER = new RegExp(String.raw`^${WITH_VAT}(?:(?:/|za\s|per\s)\s*(?:1\s*)?(?:min|hod|h(?!\p{L}))|/\s*(?:den|day|m[eě]s|month|rok|ks))\p{L}*`, "iu");
/** A car's consumption or a charging speed. */
const KWH_PER_OTHER = /^\s*(?:(?:\/|na\s|per\s)\s*(?:\d+\s*)?(?:km|mil|mi|min|hod|h)(?!\p{L})|\/\s*100\s*$)/iu;

/** The numbers in a cell's text with their units. */
export function numbersIn(text: string): ReceiptNumber[] {
  const numbers: ReceiptNumber[] = [];
  let labelStart = 0;
  for (const match of text.matchAll(NUMBER)) {
    const token = match[0];
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + token.length);
    if (isStrayGroup(before, token) || (/(\/|za|per)\s*$/i.test(before) && token === "1")) continue;
    const measured = measure(token, before, after);
    if (!measured || !Number.isFinite(measured.value)) continue;
    const { rest, ...number } = measured;
    numbers.push({ ...number, label: before.slice(labelStart) });
    labelStart = text.length - rest.length;
  }
  return numbers;
}

/** What a number counts; `rest` is the text after its unit. */
function measure(token: string, before: string, after: string): (Omit<ReceiptNumber, "label"> & { rest: string }) | null {
  if (KW_AFTER.test(after)) return { value: parseNumber(token), unit: "kW", perUnit: null, rest: after.replace(KW_AFTER, "") };
  for (const [unitAfter, inKwh] of [
    [KWH_AFTER, 1],
    [WH_AFTER, 1000],
  ] as const) {
    if (!unitAfter.test(after)) continue;
    const rest = after.replace(unitAfter, "");
    const perUnit = KWH_PER_OTHER.test(rest) ? "other" : null;
    return { value: parseNumber(token) / inKwh, unit: "kWh", perUnit, rest: rest.replace(KWH_PER_OTHER, "") };
  }
  for (const [unit, unitAfter, unitBefore] of [
    ["CZK", CZK_AFTER, CZK_BEFORE],
    ["otherCurrency", OTHER_AFTER, OTHER_BEFORE],
  ] as const) {
    if (!unitAfter.test(after) && !unitBefore.test(before)) continue;
    const rest = after.replace(unitAfter, "");
    const perUnit = PER_KWH.test(rest) ? "kWh" : PER_OTHER.test(rest) ? "other" : null;
    return { value: parseMoney(token), unit, perUnit, rest: rest.replace(PER_KWH, "").replace(PER_OTHER, "") };
  }
  // A number glued to an unknown letter or a percentage counts something else.
  if (/^\s*%|^\p{L}/u.test(after)) return null;
  return { value: parseNumber(token), unit: "none", perUnit: null, rest: after };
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
