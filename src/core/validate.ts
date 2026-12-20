// Checks a migrated document against the current schema and rebuilds it
// from the known fields only, so the rest of the core can trust its types.
import { CURRENT_SCHEMA_VERSION, DOC_FORMAT, type Battery, type Doc, type Session } from "./doc.ts";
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
  const price = settings.price === null ? null : number(settings.price);
  const battery = readBattery(settings.battery);

  return {
    format: DOC_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: string(raw.savedAt),
    settings: { price, battery },
    sessions: list(raw.sessions).map(readSession),
  };
}

function readBattery(value: unknown): Battery {
  const battery = record(value);
  return { cap: number(battery.cap), loss: number(battery.loss) };
}

function readSession(value: unknown): Session {
  const session = record(value);
  const shared = {
    id: string(session.id),
    date: string(session.date, DATE),
    kwh: number(session.kwh),
    note: string(session.note),
    created: string(session.created),
    ...(session.updated === undefined ? {} : { updated: string(session.updated) }),
  };
  if (session.kind === "public") {
    return {
      ...shared,
      kind: "public",
      amount: number(session.amount),
      place: string(session.place),
      operator: string(session.operator),
      power: session.power === null ? null : number(session.power),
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

function string(value: unknown, pattern?: RegExp): string {
  if (typeof value !== "string" || (pattern && !pattern.test(value))) throw new Invalid();
  return value;
}

function number(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Invalid();
  return value;
}
