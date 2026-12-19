// The one versioned document holding all app data. It is both the primary
// storage format and the Backup format (docs/spec.md §3).

export const DOC_FORMAT = "car-battery-pricing";

/** The schema version this app writes. Older versions are migrated on load. */
export const CURRENT_SCHEMA_VERSION = 2;

export type Doc = {
  format: typeof DOC_FORMAT;
  schemaVersion: typeof CURRENT_SCHEMA_VERSION;
  /** ISO timestamp of the last write. */
  savedAt: string;
  settings: Settings;
  sessions: Session[];
};

export type Settings = {
  /** Price per kWh in CZK incl. VAT, at most 2 decimals; `null` until set. */
  price: number | null;
  /** Always set; used only to log Home Sessions in pct mode. */
  battery: Battery;
};

export type Battery = {
  /** Usable battery capacity, kWh, 1–200. */
  cap: number;
  /** Charging losses, %, 0–50. */
  loss: number;
};

export type SessionMode = "pct" | "kwh" | "meter";

/** What every Session has, whatever its kind. */
type SessionCommon = {
  id: string;
  /** "YYYY-MM-DD", the day charging started; decides the Session's month. */
  date: string;
  /** Derived from the inputs, rounded to 2 dp. */
  kwh: number;
  note: string;
  /** ISO timestamp. */
  created: string;
  /** ISO timestamp of the last edit ("upraveno" marker). */
  updated?: string;
};

/** A Session on the home supply, priced at the Price per kWh valid when logged. */
export type HomeSession = SessionCommon & {
  kind: "home";
  /** Snapshot of the Price per kWh when the Session was logged. */
  price: number;
} & (
    | { mode: "pct"; p1: number; p2: number; cap: number; loss: number } // Battery snapshot
    | { mode: "kwh" }
    | { mode: "meter"; start: number; end: number }
  );

/** A Session at a public charger: the amount paid is taken from the receipt. */
export type PublicSession = SessionCommon & {
  kind: "public";
  /** CZK paid, ≥ 0 (0 = free), at most 2 decimals. */
  amount: number;
};

export type Session = HomeSession | PublicSession;

export type SessionKind = Session["kind"];
