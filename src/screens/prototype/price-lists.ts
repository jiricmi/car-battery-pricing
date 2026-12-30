// PROTOTYPE (ticket #131, throwaway, never merge). In memory only, dev server only.
// The bundled Price lists (price-lists.json), the user's edits on top of
// them, and working out the amount of a Public Session.
import { formatCost, formatDecimal, formatKwh, formatUpTo2Decimals, parseDecimal } from "../../core/index.ts";
import bundled from "./price-lists.json";

export type Band = {
  name: string;
  current: string | null;
  minKw: number | null;
  maxKw: number | null;
  pricePerKwh: number;
  freeMinutes: number;
  feePerMinute: number;
  night?: { from: string; to: string; pricePerKwh: number; feePerMinute: number };
};
export type PriceList = {
  operator: string;
  plan: string;
  /** CZK a month; shown only, never part of a Session's amount. */
  monthlyFee: number;
  planNote: string;
  validFrom: string;
  validTo: string | null;
  source: string | null;
  idle: { includedInDuration: boolean; freeMinutes?: number; feePerMinute?: number } | null;
  bands: Band[];
  /** Set by the user's edit or on a list the user added. */
  edited?: "edited" | "own";
};

const original = bundled.lists as PriceList[];
export const store = {
  lists: structuredClone(original),
  plan: { PRE: "START", "E.ON": "Drive", "ČEZ": "Basic", Shell: "Recharge" } as Record<string, string>,
};
export const OPERATORS = ["PRE", "E.ON", "ČEZ", "Shell"];

export const plansOf = (operator: string): PriceList[] => [
  ...new Map(store.lists.filter((l) => l.operator === operator).map((l) => [l.plan, l])).values(),
];
/** Every version of the user's plan, newest first. */
export const versionsOf = (operator: string): PriceList[] =>
  store.lists
    .filter((l) => l.operator === operator && l.plan === store.plan[operator])
    .sort((a, b) => b.validFrom.localeCompare(a.validFrom));
export const listFor = (operator: string, date: string): PriceList | undefined =>
  versionsOf(operator).find((l) => l.validFrom <= date && (l.validTo === null || date <= l.validTo));
export const originalOf = (list: PriceList): PriceList | undefined =>
  original.find((o) => o.operator === list.operator && o.plan === list.plan && o.validFrom === list.validFrom);

export function shiftDay(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** A new version ends the one valid until then. */
export function addVersion(list: PriceList): void {
  const before = listFor(list.operator, list.validFrom);
  if (before) before.validTo = shiftDay(list.validFrom, -1);
  store.lists.push(list);
}

/** Band by Rated power; where AC and DC overlap, up to 43 kW is taken as AC. */
export function bandFor(list: PriceList, kw: number | null): Band | undefined {
  if (list.bands.length === 1) return list.bands[0];
  if (kw === null) return undefined;
  const fits = list.bands.filter((b) => (b.minKw ?? 0) <= kw && kw <= (b.maxKw ?? Infinity));
  return fits.length > 1 ? fits.find((b) => b.current === (kw <= 43 ? "AC" : "DC")) ?? fits[0] : fits[0];
}

/** "34", "1:55" (h:mm) or "0:34:10" → seconds. */
export function parseDuration(raw: string): number | null {
  const parts = raw.trim().split(":");
  if (!parts.every((p) => /^\d+$/.test(p)) || parts.length > 3) return null;
  const [a = 0, b = 0, c = 0] = parts.map(Number);
  return parts.length === 1 ? a * 60 : a * 3600 + b * 60 + c;
}

export type Calc = { energy: number; over: number; fee: number; idle: number; total: number };
export function calculate(band: Band, kwh: number, seconds: number, idle: number): Calc {
  const over = Math.max(0, Math.ceil(seconds / 60 - band.freeMinutes));
  const energy = kwh * band.pricePerKwh;
  const fee = over * band.feePerMinute;
  return { energy, over, fee, idle, total: Math.round((energy + fee + idle) * 100) / 100 };
}

export const num = (raw: string): number | null => (raw.trim() === "" ? null : parseDecimal(raw));
export const czDate = (iso: string): string => iso.split("-").reverse().map(Number).join(". ");
export const validity = (l: PriceList): string =>
  l.validFrom === "" ? "bez uvedeného data" : l.validTo ? `${czDate(l.validFrom)} – ${czDate(l.validTo)}` : `od ${czDate(l.validFrom)}`;
export const listName = (l: PriceList): string => `${l.operator} ${l.plan}`;
export const price = (value: number): string => formatDecimal(value, Number.isInteger(value) ? 0 : 2);
export const bandTerms = (b: Band): string =>
  b.feePerMinute === 0 ? `${price(b.pricePerKwh)} Kč/kWh · poplatek za minuty neuvádí` : `${price(b.pricePerKwh)} Kč/kWh · ${b.freeMinutes} min zdarma, pak ${price(b.feePerMinute)} Kč/min`;
export function calcText(b: Band, kwh: number, c: Calc): string {
  const parts = [`${formatKwh(kwh)} × ${price(b.pricePerKwh)} Kč`];
  if (c.over > 0) parts.push(`${c.over} min × ${price(b.feePerMinute)} Kč`);
  if (c.idle > 0) parts.push(`prostoj ${formatUpTo2Decimals(c.idle)} Kč`);
  return `${parts.join(" + ")} = ${formatCost(c.total)}`;
}
