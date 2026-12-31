// Checks a migrated document against the current schema and rebuilds it
// from the known fields only, so the rest of the core can trust its types.
import {
  CURRENT_SCHEMA_VERSION,
  DOC_FORMAT,
  type Battery,
  type Doc,
  type PriceBand,
  type PriceList,
  type PublicPricing,
  type Session,
} from "./doc.ts";
import { isCalendarDate } from "./dates.ts";
import type { RawDoc } from "./migrations.ts";

/** Thrown inside this module only; `validateDocument` turns it into `null`. */
class Invalid extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The document in the current schema, or `null` when anything is off. */
export function validateDocument(raw: RawDoc): Doc | null {
  try {
    return readDoc(raw);
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

function readDoc(raw: RawDoc): Doc {
  if (raw.format !== DOC_FORMAT || raw.schemaVersion !== CURRENT_SCHEMA_VERSION) throw new Invalid();
  const settings = record(raw.settings);

  return {
    format: DOC_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: string(raw.savedAt),
    settings: {
      price: orNull(settings.price, number),
      battery: readBattery(settings.battery),
      plans: readPlans(settings.plans),
      priceLists: list(settings.priceLists).map(readPriceList),
    },
    sessions: list(raw.sessions).map(readSession),
  };
}

function readBattery(value: unknown): Battery {
  const battery = record(value);
  return { cap: number(battery.cap), loss: number(battery.loss) };
}

function readPlans(value: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(record(value)).map(([operator, plan]) => [operator, string(plan)]));
}

function readPriceList(value: unknown): PriceList {
  const priceList = record(value);
  return {
    operator: string(priceList.operator),
    plan: string(priceList.plan),
    monthlyFee: number(priceList.monthlyFee),
    planNote: string(priceList.planNote),
    validFrom: orNull(priceList.validFrom, realDay),
    validTo: orNull(priceList.validTo, realDay),
    source: orNull(priceList.source, string),
    bands: list(priceList.bands).map(readPriceBand),
  };
}

function readPriceBand(value: unknown): PriceBand {
  const band = record(value);
  const { current } = band;
  if (current !== "AC" && current !== "DC" && current !== null) throw new Invalid();
  return {
    name: string(band.name),
    current,
    minKw: orNull(band.minKw, number),
    maxKw: orNull(band.maxKw, number),
    pricePerKwh: number(band.pricePerKwh),
    freeMinutes: number(band.freeMinutes),
    feePerMinute: number(band.feePerMinute),
    ...(band.night === undefined ? {} : { night: readNight(band.night) }),
  };
}

function readNight(value: unknown): NonNullable<PriceBand["night"]> {
  const night = record(value);
  return {
    from: string(night.from),
    to: string(night.to),
    pricePerKwh: number(night.pricePerKwh),
    feePerMinute: number(night.feePerMinute),
  };
}

function readPricing(value: unknown): PublicPricing {
  const pricing = record(value);
  return {
    priceList: string(pricing.priceList),
    band: string(pricing.band),
    pricePerKwh: number(pricing.pricePerKwh),
    freeMinutes: number(pricing.freeMinutes),
    feePerMinute: number(pricing.feePerMinute),
  };
}

function readSession(value: unknown): Session {
  const session = record(value);
  const shared = {
    id: string(session.id),
    date: day(session.date),
    kwh: number(session.kwh),
    note: string(session.note),
    created: string(session.created),
    ...(session.updated === undefined ? {} : { updated: string(session.updated) }),
  };
  if (session.kind === "public") {
    const pricing = orNull(session.pricing, readPricing);
    const estimate = boolean(session.estimate);
    if (estimate && pricing === null) throw new Invalid();
    return {
      ...shared,
      kind: "public",
      amount: number(session.amount),
      place: string(session.place),
      operator: string(session.operator),
      power: orNull(session.power, number),
      duration: orNull(session.duration, number),
      idle: orNull(session.idle, number),
      pricing,
      estimate,
    };
  }
  if (session.kind !== "home") throw new Invalid();
  const common = { ...shared, kind: "home" as const, price: number(session.price) };
  switch (session.mode) {
    case "pct":
      return {
        ...common,
        mode: "pct",
        p1: number(session.p1),
        p2: number(session.p2),
        cap: number(session.cap),
        loss: number(session.loss),
      };
    case "kwh":
      return { ...common, mode: "kwh" };
    case "meter":
      return { ...common, mode: "meter", start: number(session.start), end: number(session.end) };
    default:
      throw new Invalid();
  }
}

/** A plain JSON object (not an array or `null`). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new Invalid();
  return value;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Invalid();
  return value;
}

/** `null`, or a value `read` accepts. */
function orNull<T>(value: unknown, read: (value: unknown) => T): T | null {
  return value === null ? null : read(value);
}

function string(value: unknown): string {
  if (typeof value !== "string") throw new Invalid();
  return value;
}

/** "YYYY-MM-DD". */
function day(value: unknown): string {
  const text = string(value);
  if (!DATE.test(text)) throw new Invalid();
  return text;
}

/** A `day` that exists, as Price lists' ends are worked out from their starts. */
function realDay(value: unknown): string {
  const text = day(value);
  if (!isCalendarDate(text)) throw new Invalid();
  return text;
}

function boolean(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Invalid();
  return value;
}

function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Invalid();
  return value;
}
