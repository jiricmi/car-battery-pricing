// PROTOTYPE (#134), throwaway: what a Price band charges right now and until
// when standing there costs nothing, if charging started now.
import { localDate, pad, shiftDay } from "../../core/dates.ts";
import type { Doc, PriceBand, PriceList } from "../../core/doc.ts";
import { formatPriceListPrice } from "../../core/format.ts";
import { matchingKey } from "../../core/matching.ts";
import { currentPlan, DEFAULT_PLANS, planPriceLists, validOn } from "../../core/price-lists.ts";
import { byUse, usageByMatching } from "../../core/public-usage.ts";

export type BandNow = {
  name: string;
  /** "14" */
  price: string;
  /** "od 20:00 10 Kč/kWh"; null when the price doesn't change during the day. */
  later: string | null;
  night: boolean;
  /** "15:42", "zítra 8:00"; null = the Operator states no minute fee. */
  freeUntil: string | null;
  /** "30 min", "3 h" from now. */
  freeFor: string | null;
  /** "2 Kč/min" */
  fee: string | null;
};

export type OperatorNow = {
  operator: string;
  plan: string;
  bands: BandNow[];
  /** "Od 1. 1. 2027 nový ceník: 11 / 14 / 17 Kč/kWh" */
  upcoming: string | null;
  /** ČEZ only: the idle fee isn't in the Price list data. */
  idle: string | null;
};

/** Operators with a Price list, the most used first. */
export function operatorsByUse(doc: Doc): string[] {
  const usage = usageByMatching(doc, (session) => session.operator);
  return byUse(Object.keys(DEFAULT_PLANS), (name) => usage.get(matchingKey(name)));
}

export function operatorNow({ settings }: Doc, operator: string, now: Date): OperatorNow {
  const today = localDate(now);
  const plan = currentPlan(settings, operator) ?? "";
  const lists = planPriceLists(settings, operator, plan);
  const next = lists.filter((list) => (list.validFrom ?? "") > today).at(-1);
  return {
    operator,
    plan,
    bands: validOn(lists, today)?.bands.map((band) => bandNow(band, now)) ?? [],
    upcoming: next ? upcoming(next) : null,
    idle: operator === "ČEZ" ? "Po dobití odjeďte do 10 min, pak 2 Kč/min, i když minuty zdarma ještě běží." : null,
  };
}

function upcoming({ validFrom, bands }: PriceList): string {
  const [year, month, day] = validFrom!.split("-").map(Number);
  return `Od ${day}. ${month}. ${year} nový ceník: ${bands.map((band) => formatPriceListPrice(band.pricePerKwh)).join(" / ")} Kč/kWh`;
}

function bandNow(band: PriceBand, now: Date): BandNow {
  const rate = rateAt(band, now);
  const night = band.night !== undefined && rate === band.night;
  const change = band.night && band.night.pricePerKwh !== band.pricePerKwh ? nextClock(now, night ? band.night.to : band.night.from) : null;
  const base = {
    name: band.name,
    price: formatPriceListPrice(rate.pricePerKwh),
    later: change && `od ${clock(change, now)} ${formatPriceListPrice(rateAt(band, change).pricePerKwh)} Kč/kWh`,
    night,
  };
  if (band.feePerMinute === 0) return { ...base, freeUntil: null, freeFor: null, fee: null };

  // Minutes are charged once the free ones are over AND the rate then has a fee.
  let until = new Date(now.getTime() + band.freeMinutes * 60_000);
  if (rateAt(band, until).feePerMinute === 0) until = nextClock(until, band.night!.to);
  return {
    ...base,
    freeUntil: clock(until, now),
    freeFor: length(Math.floor((until.getTime() - now.getTime()) / 60_000)),
    fee: `${formatPriceListPrice(rateAt(band, until).feePerMinute)} Kč/min`,
  };
}

function rateAt(band: PriceBand, at: Date): { pricePerKwh: number; feePerMinute: number } {
  const { night } = band;
  if (!night) return band;
  const time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  const inside = night.from > night.to ? time >= night.from || time < night.to : time >= night.from && time < night.to;
  return inside ? night : band;
}

/** The next moment after `after` with this time of day. */
function nextClock(after: Date, time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(after);
  next.setHours(hours!, minutes, 0, 0);
  if (next <= after) next.setDate(next.getDate() + 1);
  return next;
}

function clock(at: Date, now: Date): string {
  const time = `${at.getHours()}:${pad(at.getMinutes())}`;
  return localDate(at) === shiftDay(localDate(now), 1) ? `zítra ${time}` : time;
}

function length(minutes: number): string {
  if (minutes < 120) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}
