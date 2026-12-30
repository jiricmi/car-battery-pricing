// Working out the amount of a Public Session from a Price list
// (docs/spec.md §4): the Price band, the amount, and why there's no
// Estimate. When in doubt the Estimate errs high.
import { rejected } from "./command.ts";
import type { PriceBand, PriceList, PublicPricing, Settings } from "./doc.ts";
import { formatDay, formatPriceListPrice } from "./format.ts";
import { round2 } from "./money.ts";
import { decimalPlaces, isBlank, parseDecimal } from "./parse.ts";
import { knownPriceLists, priceListOn } from "./price-lists.ts";

/** What a Price band charges; a stored `pricing` has the same terms. */
export type Terms = Pick<PriceBand, "pricePerKwh" | "freeMinutes" | "feePerMinute">;

export type CurrentKind = NonNullable<PriceBand["current"]>;

/** What picks the Price band besides the Price list. */
export type BandChoice = {
  /** Rated power in kW. */
  power: number | null;
  /** The name of the band the user picked. */
  band?: string | null;
  /** AC or DC as the Receipt says, deciding between bands that share a kW range. */
  current?: CurrentKind | null;
};

/** Up to this Rated power a charger is taken as AC where both AC and DC fit. */
const MAX_AC_KW = 43;

/** The band the user picked, else the only one, else the one the Rated power falls in; `null` = the user has to pick. */
export function chosenBand({ bands }: PriceList, { power, band, current }: BandChoice): PriceBand | null {
  const picked = bands.find((candidate) => candidate.name === band);
  if (picked) return picked;
  if (bands.length === 1) return bands[0]!;
  if (power === null) return null;
  const fitting = bands.filter(({ minKw, maxKw }) => (minKw ?? 0) <= power && power <= (maxKw ?? Infinity));
  if (fitting.length <= 1) return fitting[0] ?? null;
  const kind = current ?? (power <= MAX_AC_KW ? "AC" : "DC");
  return fitting.find((candidate) => candidate.current === kind) ?? null;
}

/** What is charged for; `duration` in seconds, `idle` in CZK. */
export type Charged = { kwh: number; duration: number | null; idle: number | null };

export type WorkedOut = {
  /** CZK, rounded to 2 dp, the Idle amount included. */
  amount: number;
  /** Started minutes over the free ones that are paid for. */
  over: number;
  /** CZK for them, part of `amount`. */
  fee: number;
};

/** The amount by the terms, or `null` when they need a Duration and there's none. */
export function workOutAmount(terms: Terms, { kwh, duration, idle }: Charged): WorkedOut | null {
  if (terms.feePerMinute !== 0 && duration === null) return null;
  const over =
    duration === null || terms.feePerMinute === 0 ? 0 : Math.max(0, Math.ceil((duration - terms.freeMinutes * 60) / 60));
  const fee = over * terms.feePerMinute;
  return { amount: round2(kwh * terms.pricePerKwh + fee + (idle ?? 0)), over, fee };
}

/** The amount as stored with a Public Session that isn't entered but worked out. */
export type Estimate = { amount: number; idle: number | null; pricing: PublicPricing };

/** The Estimate by the terms in `pricing`, or why it needs a Duration (Czech). */
export function estimateBy(
  pricing: PublicPricing,
  charged: Charged,
): { ok: true; estimate: Estimate } | { ok: false; error: string } {
  const workedOut = workOutAmount(pricing, charged);
  if (workedOut === null) return rejected(missingDurationText(pricing));
  return { ok: true, estimate: { amount: workedOut.amount, idle: charged.idle, pricing } };
}

/** The terms for a Public Session by the Price list valid on its date, or why there are none (Czech). */
export function pricingFor(
  settings: Settings,
  { operator, date, ...choice }: BandChoice & { operator: string; date: string },
): { ok: true; pricing: PublicPricing } | { ok: false; error: string } {
  const list = priceListOn(settings, operator, date);
  if (list === null) return rejected(missingPriceListText(settings, operator, date));
  const band = chosenBand(list, choice);
  if (band === null) return rejected(PICK_BAND);
  const { name, pricePerKwh, freeMinutes, feePerMinute } = band;
  return { ok: true, pricing: { priceList: priceListName(list), band: name, pricePerKwh, freeMinutes, feePerMinute } };
}

/** "PRE START" */
export function priceListName({ operator, plan }: Pick<PriceList, "operator" | "plan">): string {
  return `${operator} ${plan}`;
}

export const PICK_BAND = "Vyberte pásmo ceníku, nebo zadejte částku.";

/** There's no Price list, so the amount has to be entered. */
export function missingPriceListText(settings: Settings, operator: string, date: string): string {
  if (operator === "") return "Zadejte zaplacenou částku.";
  return knownPriceLists(settings).some((list) => list.operator === operator)
    ? `Pro ${formatDay(date)} ceník ${operator} nemám. Zadejte částku.`
    : `Ceník ${operator} nemám. Zadejte částku.`;
}

export function missingDurationText({ freeMinutes, feePerMinute }: Terms): string {
  const fee = `${formatPriceListPrice(feePerMinute)} Kč/min`;
  return freeMinutes === 0 ? `Zadejte dobu: platí se ${fee}.` : `Zadejte dobu: po ${freeMinutes} min se platí ${fee}.`;
}

/** Prostoj as typed: empty (`null`), or more than 0 CZK with at most 2 decimals. */
export function checkIdle(raw: string): { ok: true; idle: number | null } | { ok: false; error: string } {
  if (isBlank(raw)) return { ok: true, idle: null };
  const idle = parseDecimal(raw);
  if (idle === null) return rejected("Prostoj musí být číslo, např. 40.");
  if (idle <= 0) return rejected("Prostoj musí být větší než 0 Kč.");
  if (decimalPlaces(raw) > 2) return rejected("Prostoj může mít nejvýš 2 desetinná místa.");
  return { ok: true, idle };
}
