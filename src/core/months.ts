// Calendar dates as stored in the document ("YYYY-MM-DD" days, "YYYY-MM"
// months) and the per-month queries. A Session belongs to the month of its
// date; "today" is the local calendar day of the injected now.
import type { Doc, Session } from "./doc.ts";
import { round2, roundToCzk } from "./money.ts";
import { sessionCost } from "./session-calc.ts";

/** "YYYY-MM-DD" of `now` in local time. */
export function localDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Checks a Session's date field: a real "YYYY-MM-DD" day, not after today.
 * Returns a Czech error, or `null` when the date is fine.
 */
export function sessionDateError(date: string, now: Date): string | null {
  if (date.trim() === "") return "Zadejte datum.";
  if (!isCalendarDate(date)) return "Zadejte platné datum.";
  // "YYYY-MM-DD" strings compare in calendar order.
  if (date > localDate(now)) return "Datum nemůže být v budoucnosti.";
  return null;
}

function isCalendarDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

/** The "YYYY-MM" month a "YYYY-MM-DD" date belongs to. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** The month a Session belongs to: the month of the day charging started. */
export function sessionMonth(session: Session): string {
  return monthOf(session.date);
}

/** The current "YYYY-MM" month in local time. */
export function currentMonth(now: Date): string {
  return monthOf(localDate(now));
}

/** The Sessions belonging to `month` ("YYYY-MM"), in document order. */
export function sessionsInMonth(doc: Doc, month: string): Session[] {
  return doc.sessions.filter((session) => sessionMonth(session) === month);
}

/** Month total in whole CZK: the exact sum of the month's Session costs, rounded once. */
export function monthTotal(doc: Doc, month: string): number {
  return roundToCzk(sessionsInMonth(doc, month).reduce((sum, session) => sum + sessionCost(session), 0));
}

/** The month's kWh, 2 dp. */
export function monthKwh(doc: Doc, month: string): number {
  return round2(sessionsInMonth(doc, month).reduce((sum, session) => sum + session.kwh, 0));
}
