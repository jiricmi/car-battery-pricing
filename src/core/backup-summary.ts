// Restoring from a Backup (docs/spec.md §6): the import preview.
import type { Doc } from "./doc.ts";

/** What the import preview shows before the user confirms. */
export type BackupSummary = {
  sessions: number;
  /** How many of `sessions` are Home and how many Public. */
  home: number;
  public: number;
  /** Earliest and latest Session date ("YYYY-MM-DD"), `null` without Sessions. */
  from: string | null;
  to: string | null;
};

/** The Session count (with its Home / Public split) and date range of a loaded Backup. */
export function backupSummary(doc: Doc): BackupSummary {
  // "YYYY-MM-DD" strings sort chronologically.
  const dates = doc.sessions.map((session) => session.date).sort();
  const publicCount = doc.sessions.filter((session) => session.kind === "public").length;
  return {
    sessions: doc.sessions.length,
    home: doc.sessions.length - publicCount,
    public: publicCount,
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
  };
}
