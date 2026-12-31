// Ceníky (docs/spec.md §5.7): what an Operator charges right now, and until
// when standing at its charger is free if charging started now.
import { localDate, pad, shiftDay } from "./dates.ts";
import type { Doc, PriceBand, PriceList } from "./doc.ts";
import { LEAVE_AFTER_CHARGING } from "./estimate-form.ts";
import { formatDay, formatPriceListPrice } from "./format.ts";
import { operatorGroups } from "./operators.ts";
import { bandPrice } from "./price-list-format.ts";
import { currentPlan, knownPriceLists, planPriceLists, validOn } from "./price-lists.ts";

/** The Operators with a Price list, in the Operator picker's order. */
export function operatorsWithPriceList(doc: Doc): string[] {
  const { czech, abroad } = operatorGroups(doc);
  const known = new Set(knownPriceLists(doc.settings).map((list) => list.operator));
  return [...czech, ...abroad].map(({ name }) => name).filter((name) => known.has(name));
}

/** One Price band right now. */
export type BandRate = {
  name: string;
  /** "14", in Kč/kWh. */
  price: string;
  /** "od 20:00 8 Kč/kWh", at night "noční sazba, od 8:00 9,50 Kč/kWh"; `null` when the price stays. */
  change: string | null;
  /** Until when no minute is charged: "17:00" and "3 h, pak 1 Kč/min"; `null` without free minutes or a minute fee. */
  free: { until: string; terms: string } | null;
  /** What to say when `free` is `null`. */
  minutes: string | null;
};

export type OperatorRates = {
  plan: string;
  /** Of the Price list valid today; empty without one. */
  bands: BandRate[];
  /** "Od 1. 1. 2027 nový ceník: 11 / 14 / 17 Kč/kWh"; `null` without one. */
  upcoming: string | null;
  /** A fee that can come before the free minutes run out. */
  warning: string | null;
};

export function operatorRates({ settings }: Doc, operator: string, now: Date): OperatorRates {
  const today = localDate(now);
  const plan = currentPlan(settings, operator);
  const lists = planPriceLists(settings, operator, plan);
  const next = lists.filter(({ validFrom }) => validFrom !== null && validFrom > today).at(-1);
  // Whole minutes, so the free ones never seem to last longer.
  const minute = new Date(now);
  minute.setSeconds(0, 0);
  return {
    plan: plan ?? "",
    bands: (validOn(lists, today)?.bands ?? []).map((band) => bandRate(band, minute)),
    upcoming: next ? upcoming(next) : null,
    warning: Object.hasOwn(LEAVE_AFTER_CHARGING, operator) ? LEAVE_AFTER_CHARGING[operator]! : null,
  };
}

function upcoming({ validFrom, bands }: PriceList): string {
  return `Od ${formatDay(validFrom!)} nový ceník: ${bands.map((band) => formatPriceListPrice(band.pricePerKwh)).join(" / ")} Kč/kWh`;
}

function bandRate(band: PriceBand, now: Date): BandRate {
  return {
    name: band.name,
    price: formatPriceListPrice(rateAt(band, now).pricePerKwh),
    change: priceChange(band, now),
    ...freeTime(band, now),
  };
}

function priceChange(band: PriceBand, now: Date): string | null {
  if (!band.night || band.night.pricePerKwh === band.pricePerKwh) return null;
  const at = nextSwitch(band.night, now);
  const text = `od ${clock(at, now)} ${bandPrice(rateAt(band, at))}`;
  return isNight(band, now) ? `noční sazba, ${text}` : text;
}

function freeTime(band: PriceBand, now: Date): Pick<BandRate, "free" | "minutes"> {
  const until = firstCharged(band, now);
  if (until === null) return { free: null, minutes: "Poplatek za minuty neuvádí." };
  const fee = `${formatPriceListPrice(rateAt(band, until).feePerMinute)} Kč/min`;
  const minutes = Math.round((until.getTime() - now.getTime()) / 60_000);
  if (minutes === 0) return { free: null, minutes: `Od začátku ${fee}.` };
  return { free: { until: clock(until, now), terms: `${length(minutes)}, pak ${fee}` }, minutes: null };
}

/**
 * The first charged minute when charging starts now: the free ones are over
 * and the rate then has a fee. They run at night too: E.ON contradicts itself
 * on that, and this is the earlier time.
 */
function firstCharged(band: PriceBand, now: Date): Date | null {
  const over = new Date(now.getTime() + band.freeMinutes * 60_000);
  if (rateAt(band, over).feePerMinute > 0) return over;
  if (!band.night) return null;
  const change = nextSwitch(band.night, over);
  return rateAt(band, change).feePerMinute > 0 ? change : null;
}

type Night = NonNullable<PriceBand["night"]>;

function rateAt(band: PriceBand, at: Date): Pick<PriceBand, "pricePerKwh" | "feePerMinute"> {
  return isNight(band, at) ? band.night! : band;
}

/** From `from` up to, not including, `to`, usually over midnight. */
function isNight({ night }: PriceBand, at: Date): boolean {
  if (!night) return false;
  // "HH:MM" strings compare in clock order.
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return night.from > night.to ? time >= night.from || time < night.to : time >= night.from && time < night.to;
}

/** When the night next starts or ends after `after`. */
function nextSwitch({ from, to }: Night, after: Date): Date {
  const [start, end] = [nextTime(from, after), nextTime(to, after)];
  return start < end ? start : end;
}

function nextTime(time: string, after: Date): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(after);
  next.setHours(hours!, minutes, 0, 0);
  if (next <= after) next.setDate(next.getDate() + 1);
  return next;
}

/** "17:00", "zítra 8:00", later "2. 1. 2027 8:00". */
function clock(at: Date, now: Date): string {
  const time = `${at.getHours()}:${pad(at.getMinutes())}`;
  const [day, today] = [localDate(at), localDate(now)];
  if (day === today) return time;
  return day === shiftDay(today, 1) ? `zítra ${time}` : `${formatDay(day)} ${time}`;
}

/** "90 min", from 2 hours "3 h", "7 h 30 min". */
function length(minutes: number): string {
  if (minutes < 120) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest === 0 ? "" : ` ${rest} min`}`;
}
