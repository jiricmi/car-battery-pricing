// Checks a migrated document against the current schema and rebuilds it
// from the known fields only, so the rest of the core can trust its types.
import { CURRENT_SCHEMA_VERSION, DOC_FORMAT, type Car, type Doc, type Payment, type Session } from "./doc.ts";
import type { RawDoc } from "./migrations.ts";

/** Thrown inside this module only; `validateDocument` turns it into `null`. */
class Invalid extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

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

  const cars = list(raw.cars).map(readCar);
  if (cars.length === 0) throw new Invalid(); // logging always needs a Car
  const carIds = new Set(cars.map((car) => car.id));

  const sessions = list(raw.sessions).map(readSession);
  if (sessions.some((session) => !carIds.has(session.carId))) throw new Invalid();

  const payments = list(raw.payments).map(readPayment);
  if (new Set(payments.map((payment) => payment.month)).size !== payments.length) throw new Invalid();

  return {
    format: DOC_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: string(raw.savedAt),
    settings: { price },
    cars,
    sessions,
    payments,
  };
}

function readCar(value: unknown): Car {
  const car = record(value);
  return { id: string(car.id), name: string(car.name), cap: number(car.cap), loss: number(car.loss) };
}

function readSession(value: unknown): Session {
  const session = record(value);
  const common = {
    id: string(session.id),
    date: string(session.date, DATE),
    carId: string(session.carId),
    kwh: number(session.kwh),
    price: number(session.price),
    note: string(session.note),
    created: string(session.created),
    ...(session.updated === undefined ? {} : { updated: string(session.updated) }),
  };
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

function readPayment(value: unknown): Payment {
  const payment = record(value);
  return {
    month: string(payment.month, MONTH),
    date: string(payment.date, DATE),
    amount: number(payment.amount),
  };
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
