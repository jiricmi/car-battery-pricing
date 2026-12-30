// Reading a Receipt (docs/spec.md §4): from lines of text with boxes to a
// Public Session's fields, each a value or the reason it's empty. An
// empty field beats a wrong one: when equal evidence differs, nothing is
// picked.
import { localDate } from "../dates.ts";
import type { Doc } from "../doc.ts";
import type { CurrentKind } from "../estimate.ts";
import { round2 } from "../money.ts";
import { builtInOperatorAtStart } from "../operators.ts";
import { earlierPlace } from "../places.ts";
import { evseOperators } from "./evse-id.ts";
import { hasKeyword, plainText } from "./keywords.ts";
import { labelOf, meaningOf, pageRows, type Cell, type ReceiptText } from "./layout.ts";
import { datesIn, daysBetween, hasDay } from "./receipt-dates.ts";
import { findDuration } from "./receipt-duration.ts";
import { numbersIn, type ReceiptNumber } from "./receipt-numbers.ts";
import { findPlace } from "./receipt-place.ts";

/**
 * Why a field is empty: not on the Receipt, different values with equal
 * evidence, digits that can't be trusted (a lost decimal point), an amount
 * not in CZK, a date after today.
 */
export type EmptyReason = "missing" | "unclear" | "unreadable" | "otherCurrency" | "future";

/** A value read from the Receipt, or why there is none. */
export type Found<T> = { value: T } | { value: null; reason: EmptyReason };

/** The fields a Receipt can fill in, named as in the Zápis draft. */
export type ReceiptFields = {
  /** "YYYY-MM-DD". */
  date: Found<string>;
  /** As on the Receipt, not rounded. */
  publicKwh: Found<number>;
  /** Whole seconds. */
  duration: Found<number>;
  /** CZK; 0 = free charging. */
  amount: Found<number>;
  place: Found<string>;
  operator: Found<string>;
  /** kW. */
  power: Found<number>;
};

export type ReceiptField = keyof ReceiptFields;

/** All of them, in the order of the form. */
export const RECEIPT_FIELDS: readonly ReceiptField[] = ["date", "publicKwh", "duration", "amount", "place", "operator", "power"];

export type ReceiptReading =
  /** `current`: AC or DC, only to pick the Price band; `null` = not shown, or both are. */
  | { outcome: "read"; fields: ReceiptFields; current: CurrentKind | null }
  /** No kWh, amount or date. */
  | { outcome: "nothing" }
  /** Two or more rows with both a date and kWh. */
  | { outcome: "several" };

const KWH_GOOD = ["nabit", "energie", "energy", "odebran", "spotreb", "mnozstvi", "delivered", "consumed", "dodan"];
const KWH_BAD = ["za kwh", "za 1 kwh", "per kwh", "kapacit", "baterie", "battery", "soc", "elektromer", "vozidl", "vehicle"];
/** Of the car or of many Sessions. */
const KWH_NEVER = ["prumer", "average", "avg"];
const PRICE = ["cena", "price", "sazba", "tarif"];
const AMOUNT_GOOD = ["celkem", "celkova", "k uhrade", "zaplaceno", "uhrazeno", "uctovano", "total", "paid", "charged", "castka", "s dph", "vcetne dph"];
const AMOUNT_BAD = [
  "bez dph", "zaklad", "mezisoucet", "subtotal", "jednotkova cena", "unit price", "sazba", "tarif", "blokac", "rezervac", "autoriz", "uvolnen",
  "released", "hold", "sleva", "discount", "kredit", "zustatek", "balance",
];
const VAT = ["dph", "vat"];
const WITH_VAT = ["s dph", "vc dph", "vcetne dph", "incl vat", "including vat", "with vat"];
/** A label of a price per something: "Cena/kWh", "Cena (Kč/kWh)", "Cena za 1 kWh", "Cena kWh". */
const PER_KWH_LABEL = /(\/|\bza|\bper)\s*(1\s*)?k\s?wh|\b(cena|price|sazba|tarif)[^\d]{0,30}\bkwh/;
const PER_TIME_LABEL = /(\/|\bza|\bper)\s*(1\s*)?(min|hod|h\b)/;
/** "1 kWh" next to a price; "1,00 kWh" may be a Session's. */
const ONE_KWH = /(?<!\d[.,\s]?)1\s*kwh/;
const START = ["start", "zahajen", "zacat"];
const DATE_GOOD = ["plneni", "nabijeni", "date"];
const DATE_BAD = ["vystaven", "platby", "payment", "issue", "issued", "invoice", "tisk", "printed", "konec", "ukonc", "end"];
/** When to pay by or how long something is valid: never the day of charging. */
const DATE_NEVER = ["splatn", "due", "uhrad do", "zaplat do", "pay by", "platnost", "platne do", "valid until", "expir"];
const DURATION = ["doba", "trvani", "duration"];
const POWER_GOOD = ["typ 2", "typ2", "type 2", "type2", "ccs", "ccs2", "chademo", "ac", "dc", "vykon stanice"];
const POWER_BAD = ["prumer", "spick", "average", "avg", "peak", "dosazen", "max", "maximal", "maximum", "rychlost", "speed"];
/** What a line about the charger has besides AC / DC. */
const CHARGER = ["typ", "type", "ccs", "ccs2", "chademo", "konektor", "connector", "nabijeni", "dobijeni", "charging", "proud", "vykon", "power"];
const CAR = ["vozidl", "vehicle", "baterie", "battery"];
const AVERAGE_SIGN = /[ø⌀∅]|\bprum\b/;

/** More than any car takes: a lost decimal point. */
const MAX_KWH = 200;
/** Kč per kWh outside of these is unlikely to be this charging's amount. */
const USUAL_PRICE = { min: 2, max: 30 };
/** Outside of these the amount lost its decimal point or some digits. */
const POSSIBLE_PRICE = { min: 1, max: 60 };
const MAX_AMOUNT = MAX_KWH * USUAL_PRICE.max;

type Candidate<T> = { value: T; score: number };

/** Reads the Receipt; earlier Places come from the document's Public Sessions. */
export function readReceipt(doc: Doc, receipt: ReceiptText, now: Date): ReceiptReading {
  const rows = receipt.pages.flatMap(pageRows);
  if (rows.filter(isSessionRow).length >= 2) return { outcome: "several" };
  const cells = rows.flat();

  const { publicKwh, amount } = findKwhAndAmount(cells);
  const date = findDate(cells, localDate(now));
  if (publicKwh.value === null && amount.value === null && date.value === null) return { outcome: "nothing" };

  const place = findPlace(cells, (name) => earlierPlace(doc, name));
  const fields: ReceiptFields = {
    date,
    publicKwh,
    duration: findDuration(cells),
    amount,
    place: place === null ? empty("missing") : { value: place },
    operator: findOperator(cells, place),
    power: findPower(cells),
  };
  return { outcome: "read", fields, current: findCurrent(cells) };
}

function empty(reason: EmptyReason): { value: null; reason: EmptyReason } {
  return { value: null, reason };
}

/** A row of a list of Sessions. */
function isSessionRow(row: Cell[]): boolean {
  const hasKwh = row.some((cell) => numbersIn(cell.text).some(({ unit, value, perUnit }) => unit === "kWh" && perUnit === null && value > 0));
  return hasKwh && hasDay(row.map((cell) => cell.plain).join("  "));
}

/** The best scored value; `minScore` is what counts as evidence at all. */
function best<T>(candidates: Candidate<T>[], minScore: number, key: (value: T) => unknown = (value) => value): Found<T> {
  const top = topScored(candidates);
  const [first] = top;
  if (first === undefined || first.score < minScore) return empty("missing");
  return new Set(top.map(({ value }) => key(value))).size > 1 ? empty("unclear") : { value: first.value };
}

function topScored<T extends { score: number }>(candidates: T[]): T[] {
  const top = topScore(candidates);
  return candidates.filter(({ score }) => score === top);
}

function topScore(candidates: { score: number }[]): number {
  return Math.max(...candidates.map(({ score }) => score));
}

function findKwhAndAmount(cells: Cell[]): { publicKwh: Found<number>; amount: Found<number> } {
  const { kwh, lost } = kwhCandidates(cells);
  const { amounts, foreign, unitPrices } = amountCandidates(cells);
  weighBasePlusVat(amounts);
  weighUnitPrice(kwh, amounts, unitPrices);

  const publicKwh = findKwh(kwh, lost);
  const amount = findAmount(amounts, publicKwh.value, unitPrices);
  const paidInOther = foreign.some(({ score }) => score >= 2 && (amount.value === null || score > topScore(amounts)));
  return { publicKwh, amount: paidInOther ? empty("otherCurrency") : amount };
}

/** The same number but for the decimal point: "40947" and "409,47". */
function sameDigits(a: string, b: string): boolean {
  const significant = (digits: string): string => digits.replace(/\D/g, "").replace(/0+$/, "");
  return significant(a) === significant(b);
}

/** Digits that lost their decimal point, as read: "3096", "30 96". */
type LostKwh = { digits: string; score: number };

function findKwh(kwh: Candidate<number>[], lost: LostKwh[]): Found<number> {
  // The same kWh shown with 2 and with 4 decimals is one value.
  const found = best(kwh, 1, round2);
  // One that lost its decimal point is still there: a value no better labelled counts something else.
  const blocks = ({ digits, score }: LostKwh): boolean =>
    score >= 1 && score >= topScore(kwh) && (found.value === null || !sameDigits(digits, String(found.value)));
  return lost.some(blocks) ? empty("unreadable") : found;
}

function findAmount(amounts: Amount[], kwh: number | null, unitPrices: number[]): Found<number> {
  const within = (price: number, { min, max }: { min: number; max: number }): boolean => price >= min && price <= max;
  const possible: Amount[] = [];
  const impossible: Amount[] = [];
  for (const amount of amounts) {
    const price = kwh === null || amount.value === 0 ? null : amount.value / kwh;
    const unusual = price !== null && !within(price, USUAL_PRICE);
    const contradicted = unusual && unitPrices.length > 0 && !unitPrices.some((unitPrice) => fitsPrice(kwh ?? 0, unitPrice, amount.value));
    if (amount.value > MAX_AMOUNT || (price !== null && !within(price, POSSIBLE_PRICE)) || contradicted) impossible.push(amount);
    else possible.push(unusual ? { ...amount, score: amount.score - 2 } : amount);
  }
  // An impossible one labelled better is the amount misread, so the others are something else;
  // so is an equally labelled one that lost its decimal point.
  const found = best(possible, 2);
  const isMisread = ({ value, score }: Amount): boolean => {
    if (score < 2 || (found.value !== null && sameDigits(String(value), String(found.value)))) return false;
    return score > topScore(possible) || (score === topScore(possible) && value > (found.value ?? 0));
  };
  return impossible.some(isMisread) ? empty("unreadable") : found;
}

function kwhCandidates(cells: Cell[]): { kwh: Candidate<number>[]; lost: LostKwh[] } {
  const kwh: Candidate<number>[] = [];
  const lost: LostKwh[] = [];
  for (const cell of cells) {
    const meaning = meaningOf(cell);
    const perDistance = /100\s*km/.test(meaning.replace(/kwh\s*(\/|na|per)\s*100\s*km/g, ""));
    if (hasKeyword(meaning, KWH_NEVER) || perDistance) continue;
    const weight = (hasKeyword(meaning, KWH_GOOD) ? 2 : 0) - (hasKeyword(meaning, KWH_BAD) ? 3 : 0);
    const numbers = numbersIn(cell.text);
    const add = (values: number[], score: number): void => {
      for (const value of values) {
        if (value > MAX_KWH) lost.push({ digits: String(value), score });
        else if (round2(value) > 0) kwh.push({ value, score });
      }
    };
    const withUnit = numbers.filter(({ unit }) => unit === "kWh");
    const unitOfPrice = ONE_KWH.test(cell.plain) && numbers.some(({ unit }) => unit === "CZK" || unit === "otherCurrency");
    add(withUnit.filter(({ value, perUnit }) => perUnit === null && !(unitOfPrice && value === 1)).map(({ value }) => value), 3 + weight);
    const [, digits] = /(\d[\d\s.,]*)k\s?w\s?h/.exec(cell.plain) ?? [];
    if (digits !== undefined) {
      if (withUnit.length === 0 && !/(\/|za|per)\s*1\s*kwh/.test(cell.plain)) lost.push({ digits, score: 3 + weight });
      continue;
    }
    // No unit of its own, but next to a kWh label ("Energie (kWh)").
    const labelled = /(?<!\/\s?)kwh(?!\s*\/)/.test(meaning) && !hasKeyword(meaning, PRICE) && datesIn(cell.plain).length === 0;
    if (labelled && numbers.every(({ unit }) => unit === "none")) add(numbers.map(({ value }) => value), 2 + weight);
  }
  return { kwh, lost };
}

type Amount = Candidate<number> & { /** A hold, a base without VAT…: never the total. */ demoted: boolean };

function amountCandidates(cells: Cell[]): { amounts: Amount[]; foreign: Amount[]; unitPrices: number[] } {
  const amounts: Amount[] = [];
  const foreign: Amount[] = [];
  const unitPrices: number[] = [];
  for (const cell of cells) {
    const meaning = meaningOf(cell);
    const bad = hasKeyword(meaning, AMOUNT_BAD);
    const vatOnly = hasKeyword(meaning, VAT) && !hasKeyword(meaning, WITH_VAT);
    const good = hasKeyword(meaning, AMOUNT_GOOD) && !vatOnly;
    const score = 3 + (good ? 2 : 0) - (bad ? 3 : 0) - (vatOnly ? 3 : 0);
    for (const { value, unit, perUnit } of pricesIn(cell)) {
      if (perUnit === null) (unit === "CZK" ? amounts : foreign).push({ value: round2(value), score, demoted: bad || vatOnly });
      else if (perUnit === "kWh" && unit === "CZK") unitPrices.push(value);
    }
  }
  return { amounts, foreign, unitPrices };
}

/** The money in a cell; `perUnit` also when only its label says so ("Cena/kWh 9,90 Kč"). */
function pricesIn(cell: Cell): ReceiptNumber[] {
  const isMoney = ({ unit }: ReceiptNumber): boolean => unit === "CZK" || unit === "otherCurrency";
  const label = meaningOf(cell) === cell.plain ? "" : (labelOf(cell)?.plain ?? "");
  // A label with its own price labels that one.
  let sincePrice = numbersIn(label).some(isMoney) ? "" : label;
  return numbersIn(cell.text).flatMap((number) => {
    const own = plainText(number.label);
    sincePrice = `${sincePrice} ${own}`;
    if (!isMoney(number)) {
      if (number.unit === "kWh" && number.value === 1 && ONE_KWH.test(cell.plain)) sincePrice += " /1 kwh";
      return [];
    }
    const says = /[a-z]{3}/.test(own) ? own : sincePrice;
    sincePrice = "";
    const perUnit = number.perUnit ?? (PER_KWH_LABEL.test(says) ? "kWh" : PER_TIME_LABEL.test(says) ? "other" : null);
    return [{ ...number, perUnit }];
  });
}

/** An amount that is the sum of two others (base + VAT) is the total. */
function weighBasePlusVat(amounts: Amount[]): void {
  for (const total of amounts) {
    if (total.demoted) continue;
    const parts = amounts.filter((amount) => amount !== total && amount.value > 0);
    const pair = parts
      .flatMap((a, index) => parts.slice(index + 1).map((b) => [a, b] as const))
      .find(([a, b]) => Math.abs(a.value + b.value - total.value) < 0.015);
    if (!pair) continue;
    total.score += 2;
    for (const part of pair) part.score -= 2;
  }
}

/** With a price per kWh on the Receipt, the kWh and amount that fit it win. */
function weighUnitPrice(kwh: Candidate<number>[], amounts: Amount[], unitPrices: number[]): void {
  const fitting = unitPrices.flatMap((price) =>
    kwh.flatMap((energy) =>
      amounts
        .filter(({ value }) => value > 0 && fitsPrice(energy.value, price, value))
        .map((amount) => ({ energy, amount, score: energy.score + amount.score })),
    ),
  );
  if (fitting.length === 0) return;
  const winners = topScored(fitting);
  for (const energy of new Set(winners.map((pair) => pair.energy))) energy.score += 3;
  for (const amount of new Set(winners.map((pair) => pair.amount))) amount.score += 3;
}

function fitsPrice(kwh: number, unitPrice: number, amount: number): boolean {
  return Math.abs(kwh * unitPrice - amount) <= Math.max(1, amount * 0.01);
}

function findDate(cells: Cell[], today: string): Found<string> {
  const all = cells.flatMap((cell) => {
    const meaning = meaningOf(cell);
    if (hasKeyword(meaning, DATE_NEVER)) return [];
    const good = hasKeyword(meaning, START) ? 3 : hasKeyword(meaning, DATE_GOOD) ? 2 : 0;
    const score = good - (hasKeyword(meaning, DATE_BAD) ? 3 : 0);
    // "Doba 02.10.26" is 2 hours; with a whole year it is a date.
    const isTime = (date: string): boolean => hasKeyword(meaning, DURATION) && !cell.plain.includes(date.slice(0, 4));
    return datesIn(cell.plain).flatMap((value): Candidate<string>[] => (isTime(value) ? [] : [{ value, score }]));
  });
  const past = all.filter(({ value }) => value <= today);
  if (past.length === 0) return empty(all.length > 0 ? "future" : "missing");
  const days = topScored(past)
    .map(({ value }) => value)
    .sort();
  const [first = "", last = first] = [days[0], days.at(-1)];
  // Charging past midnight: it belongs to the day it started.
  return daysBetween(first, last) <= 1 ? { value: first } : empty("unclear");
}

/** By the EVSE ID, otherwise a built-in name the station's name starts with. */
function findOperator(cells: Cell[], place: string | null): Found<string> {
  const byId = new Set(cells.flatMap((cell) => evseOperators(cell.raw)));
  if (byId.size > 1) return empty("unclear");
  const [operator = place && builtInOperatorAtStart(place)?.name] = byId;
  return operator ? { value: operator } : empty("missing");
}

/** Not the charger's own power, or can't be told: "Průměrný výkon", "Ø DC", just "Nabíjecí výkon". */
function isMeasuredPower(cell: Cell): boolean {
  const measured = (plain: string): boolean =>
    hasKeyword(plain, POWER_BAD) || AVERAGE_SIGN.test(plain) || (hasKeyword(plain, ["vykon", "power"]) && !hasKeyword(plain, ["vykon stanice"]));
  if (measured(cell.plain)) return true;
  // "CCS 48 kW" says what it is but not whose; a label with its own value labels that one.
  const label = labelOf(cell);
  const labelsCell = label && !/\d/.test(label.plain) && (label.row === cell.row || label.row.at(-1) === label);
  return !!labelsCell && !hasKeyword(cell.plain, ["vykon stanice"]) && measured(label.plain);
}

/** The charger's own kW: with its connector, AC / DC or a "Výkon stanice" label. */
function findPower(cells: Cell[]): Found<number> {
  const powers = cells.flatMap((cell) => {
    if (!hasKeyword(meaningOf(cell), POWER_GOOD) || isMeasuredPower(cell)) return [];
    return numbersIn(cell.text)
      .filter(({ unit, value }) => unit === "kW" && value > 0 && value <= 1000 && Number.isInteger(round2(value * 10)))
      .map(({ value }): Candidate<number> => ({ value, score: 1 }));
  });
  return best(powers, 1);
}

/** AC or DC in a line about the charger, not in a name or a number ("Motel AC", "DC-1234"). */
function findCurrent(cells: Cell[]): CurrentKind | null {
  const kinds = new Set(
    cells.flatMap((cell) => {
      const meaning = meaningOf(cell);
      const aboutCharger = /^(ac|dc)$/.test(cell.plain) || /\d\s*kw(?!\s?h)/.test(cell.plain) || hasKeyword(meaning, CHARGER);
      if (!aboutCharger || hasKeyword(meaning, CAR)) return [];
      return [...cell.plain.matchAll(/(?<![a-z0-9])(ac|dc)(?![a-z0-9]|[-_][a-z0-9])/g)].map(([kind]) => (kind === "ac" ? "AC" : "DC"));
    }),
  );
  const [kind = null] = kinds;
  return kinds.size > 1 ? null : kind;
}
