// The one versioned document holding all app data. It is both the primary
// storage format and the Backup format (docs/spec.md §3).

export const DOC_FORMAT = "car-battery-pricing";

/** The schema version this app writes. Older versions are migrated on load. */
export const CURRENT_SCHEMA_VERSION = 1;

export type Doc = {
  format: typeof DOC_FORMAT;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  /** ISO timestamp of the last write. */
  savedAt: string;
  settings: Settings;
  cars: Car[];
  sessions: Session[];
  payments: Payment[];
};

export type Settings = {
  /** Price per kWh in CZK incl. VAT, at most 2 decimals; `null` until set. */
  price: number | null;
};

export type Car = {
  id: string;
  /** Non-empty, unique case-insensitive. */
  name: string;
  /** Usable battery capacity, kWh, 1–200. */
  cap: number;
  /** Charging losses, %, 0–50. */
  loss: number;
};

export type SessionMode = "pct" | "kwh" | "meter";

export type Session = {
  id: string;
  /** "YYYY-MM-DD", the day charging started; decides the Session's month. */
  date: string;
  carId: string;
  /** Derived from the inputs, rounded to 2 dp. */
  kwh: number;
  /** Snapshot of the Price per kWh when the Session was logged. */
  price: number;
  note: string;
  /** ISO timestamp. */
  created: string;
  /** ISO timestamp of the last edit ("upraveno" marker). */
  updated?: string;
} & (
  | { mode: "pct"; p1: number; p2: number; cap: number; loss: number } // cap/loss snapshot
  | { mode: "kwh" }
  | { mode: "meter"; start: number; end: number }
);

export type Payment = {
  /** "YYYY-MM", at most one Payment per month. */
  month: string;
  /** "YYYY-MM-DD". */
  date: string;
  /** Whole CZK: the Month total when the month was marked paid. */
  amount: number;
};
