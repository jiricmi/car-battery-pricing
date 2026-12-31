// Whether the charging intro plays at this start (docs/spec.md §5.6).
import { isCalendarDate, localDate } from "./dates.ts";
import type { Doc } from "./doc.ts";
import { isFirstRun } from "./load.ts";

/** The day the intro last played ("YYYY-MM-DD", `null` = never), or that it couldn't be read. */
export type LastIntro = { ok: true; day: string | null } | { ok: false };

/** A cold start of the app, i.e. its page has just loaded. */
export type AppStart = {
  now: Date;
  lastPlayed: LastIntro;
  /** `null` while the stored data is unreadable. */
  doc: Doc | null;
  /** The app starts on Zápis / Home, whose display the intro grows into. */
  onHome: boolean;
  /** `false` when they're turned off in the system. */
  animations: boolean;
};

/** True on the first start of the day, unless something else needs the user's attention or there's nothing to grow into. */
export function playsIntro({ now, lastPlayed, doc, onHome, animations }: AppStart): boolean {
  if (!lastPlayed.ok) return false;
  const { day } = lastPlayed;
  if (day !== null && (!isCalendarDate(day) || day === localDate(now))) return false;
  return animations && onHome && doc !== null && !isFirstRun(doc);
}
