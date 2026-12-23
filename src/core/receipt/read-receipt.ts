// Reading a Receipt (docs/spec.md §4): from lines of text with boxes to a
// Public Session's six fields, each a value or the reason it's empty. An
// empty field beats a wrong one: when equal evidence differs, nothing is
// picked.
import { localDate } from "../dates.ts";
import type { Doc } from "../doc.ts";
import { round2 } from "../money.ts";
import { builtInOperatorAtStart } from "../operators.ts";
import { earlierPlace } from "../places.ts";
import { evseOperators } from "./evse-id.ts";
import { hasKeyword } from "./keywords.ts";
import { meaningOf, pageRows, type Cell, type ReceiptText } from "./layout.ts";
import { datesIn, daysBetween } from "./receipt-dates.ts";
import { numbersIn } from "./receipt-numbers.ts";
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
  /** CZK; 0 = free charging. */
  amount: Found<number>;
  place: Found<string>;
  operator: Found<string>;
  /** kW. */
  power: Found<number>;
};

export type ReceiptField = keyof ReceiptFields;

export type ReceiptReading =
  | { outcome: "read"; fields: ReceiptFields }
  /** No kWh, amount or date. */
  | { outcome: "nothing" }
  /** Two or more rows with both a date and kWh. */
  | { outcome: "several" };

const KWH_GOOD = ["nabit", "energie", "energy", "odebran", "spotreb", "mnozstvi", "delivered", "consumed", "dodan"];
const KWH_BAD = ["za kwh", "za 1 kwh", "per kwh", "kapacit", "baterie", "battery", "soc", "elektromer"];
const PRICE = ["cena", "price", "sazba", "tarif"];
const AMOUNT_GOOD = ["celkem", "celkova", "k uhrade", "zaplaceno", "uhrazeno", "uctovano", "total", "paid", "charged", "castka", "s dph", "vcetne dph"];
const AMOUNT_BAD = [
  "bez dph", "zaklad", "mezisoucet", "subtotal", "jednotkova cena", "unit price", "blokac", "rezervac", "autoriz", "uvolnen",
  "released", "hold", "sleva", "discount", "kredit", "zustatek", "balance",
];
const VAT = ["dph", "vat"];
const WITH_VAT = ["s dph", "vc dph", "vcetne dph", "incl vat", "including vat", "with vat"];
const PER_UNIT = ["za kwh", "za 1 kwh", "per kwh", "za min", "za 1 min", "per min"];
const START = ["start", "zahajen", "zacat"];
const DATE_GOOD = ["plneni", "nabijeni", "date"];
const DATE_BAD = ["vystaven", "splatnost", "platby", "payment", "issue", "issued", "invoice", "due", "tisk", "printed", "konec", "ukonc", "end"];
const POWER_GOOD = ["typ 2", "typ2", "type 2", "type2", "ccs", "ccs2", "chademo", "ac", "dc", "vykon stanice"];
const POWER_BAD = ["prumer", "spick", "average", "avg", "peak", "dosazen", "max", "maximal", "maximum"];

/** More than any car takes: a lost decimal point. */
const MAX_KWH = 200;
/** Kč per kWh outside of these is unlikely to be this charging's amount. */
const USUAL_PRICE = { min: 2, max: 30 };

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
    amount,
    place: place === null ? empty("missing") : { value: place },
    operator: findOperator(cells, place),
    power: findPower(cells),
  };
  return { outcome: "read", fields };
}

function empty(reason: EmptyReason): { value: null; reason: EmptyReason } {
  return { value: null, reason };
}

/** A row of a list of Sessions. */
function isSessionRow(row: Cell[]): boolean {
  const hasKwh = row.some((cell) => numbersIn(cell.text).some(({ unit, value }) => unit === "kWh" && value > 0));
  return hasKwh && datesIn(row.map((cell) => cell.plain).join("  ")).length > 0;
}

/** The best scored value; `minScore` is what counts as evidence at all. */
function best<T>(candidates: Candidate<T>[], minScore: number, key: (value: T) => unknown = (value) => value): Found<T> {
  const top = topScored(candidates);
  const [first] = top;
  if (first === undefined || first.score < minScore) return empty("missing");
  return new Set(top.map(({ value }) => key(value))).size > 1 ? empty("unclear") : { value: first.value };
}

function topScored<T extends { score: number }>(candidates: T[]): T[] {
  const top = Math.max(...candidates.map(({ score }) => score));
  return candidates.filter(({ score }) => score === top);
}

function findKwhAndAmount(cells: Cell[]): { publicKwh: Found<number>; amount: Found<number> } {
  const { kwh, unreadableKwh } = kwhCandidates(cells);
  const { amounts, foreign, unitPrices } = amountCandidates(cells);
  weighBasePlusVat(amounts);
  weighUnitPrice(kwh, amounts, unitPrices);

  // The same kWh shown with 2 and with 4 decimals is one value.
  const foundKwh = best(kwh, 1, round2);
  const publicKwh = foundKwh.value === null && foundKwh.reason === "missing" && unreadableKwh ? empty("unreadable") : foundKwh;
  if (publicKwh.value !== null) weighUsualPrice(publicKwh.value, amounts);

  const amount = best(amounts, 2);
  const topAmount = Math.max(...amounts.map(({ score }) => score));
  const paidInOther = foreign.some(({ score }) => score >= 2 && (amount.value === null || score > topAmount));
  return { publicKwh, amount: paidInOther ? empty("otherCurrency") : amount };
}

function kwhCandidates(cells: Cell[]): { kwh: Candidate<number>[]; unreadableKwh: boolean } {
  const kwh: Candidate<number>[] = [];
  let unreadableKwh = false;
  for (const cell of cells) {
    const meaning = meaningOf(cell);
    const weight = (hasKeyword(meaning, KWH_GOOD) ? 2 : 0) - (hasKeyword(meaning, KWH_BAD) ? 3 : 0);
    const numbers = numbersIn(cell.text);
    const withUnit = numbers.filter(({ unit }) => unit === "kWh");
    for (const { value } of withUnit) {
      if (value > MAX_KWH) unreadableKwh = true;
      else if (round2(value) > 0) kwh.push({ value, score: 3 + weight });
    }
    if (/\d\s*k\s?w\s?h/.test(cell.plain)) {
      if (withUnit.length === 0 && !/(\/|za|per)\s*1\s*kwh/.test(cell.plain)) unreadableKwh = true;
      continue;
    }
    // No unit of its own, but next to a kWh label ("Energie (kWh)").
    const labelled = /(?<!\/\s?)kwh/.test(meaning) && !hasKeyword(meaning, PRICE) && datesIn(cell.plain).length === 0;
    if (!labelled || numbers.some(({ unit }) => unit !== "none")) continue;
    for (const { value } of numbers) {
      if (value > MAX_KWH) unreadableKwh = true;
      else if (round2(value) > 0) kwh.push({ value, score: 2 + weight });
    }
  }
  return { kwh, unreadableKwh };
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
    for (const { value, unit, perUnit } of numbersIn(cell.text)) {
      if (unit !== "CZK" && unit !== "otherCurrency") continue;
      if (perUnit !== null || hasKeyword(meaning, PER_UNIT)) {
        if (unit === "CZK" && (perUnit === "kWh" || (perUnit === null && /kwh/.test(meaning)))) unitPrices.push(value);
        continue;
      }
      (unit === "CZK" ? amounts : foreign).push({ value: round2(value), score, demoted: bad || vatOnly });
    }
  }
  return { amounts, foreign, unitPrices };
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
        .filter(({ value }) => value > 0 && Math.abs(energy.value * price - value) <= Math.max(1, value * 0.01))
        .map((amount) => ({ energy, amount, score: energy.score + amount.score })),
    ),
  );
  if (fitting.length === 0) return;
  const winners = topScored(fitting);
  for (const energy of new Set(winners.map((pair) => pair.energy))) energy.score += 3;
  for (const amount of new Set(winners.map((pair) => pair.amount))) amount.score += 3;
}

function weighUsualPrice(kwh: number, amounts: Amount[]): void {
  for (const amount of amounts) {
    const price = amount.value / kwh;
    if (amount.value > 0 && (price < USUAL_PRICE.min || price > USUAL_PRICE.max)) amount.score -= 2;
  }
}

function findDate(cells: Cell[], today: string): Found<string> {
  const all = cells.flatMap((cell) => {
    const meaning = meaningOf(cell);
    const good = hasKeyword(meaning, START) ? 3 : hasKeyword(meaning, DATE_GOOD) ? 2 : 0;
    const score = good - (hasKeyword(meaning, DATE_BAD) ? 3 : 0);
    return datesIn(cell.plain).map((value): Candidate<string> => ({ value, score }));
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

/** The charger's own kW: with its connector, AC / DC or a "Výkon stanice" label. */
function findPower(cells: Cell[]): Found<number> {
  const powers = cells.flatMap((cell) => {
    const meaning = meaningOf(cell);
    if (!hasKeyword(meaning, POWER_GOOD) || hasKeyword(meaning, POWER_BAD)) return [];
    return numbersIn(cell.text)
      .filter(({ unit, value }) => unit === "kW" && value > 0 && value <= 1000 && Number.isInteger(round2(value * 10)))
      .map(({ value }): Candidate<number> => ({ value, score: 1 }));
  });
  return best(powers, 1);
}
