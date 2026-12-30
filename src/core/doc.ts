// The one versioned document holding all app data. It is both the primary
// storage format and the Backup format (docs/spec.md §3).

export const DOC_FORMAT = "car-battery-pricing";

/** The schema version this app writes. Older versions are migrated on load. */
export const CURRENT_SCHEMA_VERSION = 4;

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
  /** Operator → its Plan; an Operator that isn't here is on its default Plan. */
  plans: Record<string, string>;
  /** Only the Price lists the user edited or added; the bundled ones aren't in the document. */
  priceLists: PriceList[];
};

/** What an Operator charges on one Plan; identified by `operator`, `plan` and `validFrom`. */
export type PriceList = {
  /** Built-in Operator name. */
  operator: string;
  plan: string;
  /** CZK, shown only: not part of any Session's cost. */
  monthlyFee: number;
  planNote: string;
  /** "YYYY-MM-DD"; `null` = the Operator gives no date. */
  validFrom: string | null;
  /** "YYYY-MM-DD", inclusive; `null` = until further notice. */
  validTo: string | null;
  /** URL; `null` for the user's own. */
  source: string | null;
  bands: PriceBand[];
};

export type PriceBand = {
  name: string;
  current: "AC" | "DC" | null;
  /** Rated power limits in kW, both inclusive, at most 1 decimal; `null` = no limit. */
  minKw: number | null;
  maxKw: number | null;
  /** CZK incl. VAT. */
  pricePerKwh: number;
  freeMinutes: number;
  /** CZK for each started minute over the free ones; 0 = no minute fee. */
  feePerMinute: number;
  /** Night rate, "HH:MM" to "HH:MM"; shown only. */
  night?: { from: string; to: string; pricePerKwh: number; feePerMinute: number };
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

/** A Session at a public charger: its amount is entered, or worked out from a Price list. */
export type PublicSession = SessionCommon & {
  kind: "public";
  /** CZK, ≥ 0 (0 = free), at most 2 decimals; the Idle amount included. */
  amount: number;
  /** Idle amount in CZK, > 0, at most 2 decimals; `null` = not filled in. */
  idle: number | null;
  /** What `amount` was worked out from; `null` = the amount was entered. */
  pricing: PublicPricing | null;
  /** An Estimate, not settled yet; `true` only with `pricing`. */
  estimate: boolean;
} & PublicDetails;

/** The Price list and Price band a Public Session's amount was worked out from (a snapshot, never rewritten later). */
export type PublicPricing = {
  /** Operator and Plan, "PRE START". */
  priceList: string;
  /** The Price band's name, "UFC". */
  band: string;
  pricePerKwh: number;
  freeMinutes: number;
  feePerMinute: number;
};

/**
 * A Public Session's details: its Place, Operator, the charger's Rated
 * power and the Duration. All optional; an entered amount doesn't depend on them.
 * Stored as logged (a snapshot), never rewritten later.
 */
export type PublicDetails = {
  /** Place in the user's words, trimmed; "" = not filled in. */
  place: string;
  /** Operator name as logged, trimmed; "" = not filled in. */
  operator: string;
  /** Rated power in kW, 0 < power ≤ 1000, at most 1 decimal; `null` = not filled in. */
  power: number | null;
  /** Duration in whole seconds, > 0; `null` = not filled in. */
  duration: number | null;
};

export type Session = HomeSession | PublicSession;

export type SessionKind = Session["kind"];
