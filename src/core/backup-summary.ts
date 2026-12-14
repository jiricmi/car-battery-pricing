// Restoring from a Backup (docs/spec.md §6): the import preview.
import type { Doc } from "./doc.ts";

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
