// Restoring from a Backup (docs/spec.md §5.1, §6): the import preview and
// when Zápis offers it.
import type { Doc } from "./doc.ts";
import { DEFAULT_CAR } from "./load.ts";

/** What the import preview shows before the user confirms. */
export type BackupSummary = {
  cars: number;
  sessions: number;
  payments: number;
  /** Earliest and latest Session date ("YYYY-MM-DD"), `null` without Sessions. */
  from: string | null;
  to: string | null;
};

/** Counts and the Session date range of a loaded Backup. */
export function backupSummary(doc: Doc): BackupSummary {
  // "YYYY-MM-DD" strings sort chronologically.
  const dates = doc.sessions.map((session) => session.date).sort();
  return {
    cars: doc.cars.length,
    sessions: doc.sessions.length,
    payments: doc.payments.length,
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
  };
}

/**
 * True while the document is still the untouched default of a first run:
 * no Sessions or Payments, no price, only the default Car as created.
 */
export function isFirstRun(doc: Doc): boolean {
  const [car, ...otherCars] = doc.cars;
  return (
    doc.sessions.length === 0 &&
    doc.payments.length === 0 &&
    doc.settings.price === null &&
    otherCars.length === 0 &&
    car !== undefined &&
    car.name === DEFAULT_CAR.name &&
    car.cap === DEFAULT_CAR.cap &&
    car.loss === DEFAULT_CAR.loss
  );
}
