// The per-month queries. A Session belongs to the month of its date.
import { monthOf } from "./dates.ts";
import type { Doc, Session } from "./doc.ts";

/** The month a Session belongs to: the month of the day charging started. */
export function sessionMonth(session: Session): string {
  return monthOf(session.date);
}

/** The Sessions belonging to `month` ("YYYY-MM"), in document order. */
export function sessionsInMonth(doc: Doc, month: string): Session[] {
  return doc.sessions.filter((session) => sessionMonth(session) === month);
}
