// The per-month queries. A Session belongs to the month of its date.
import { monthOf } from "./dates.ts";
import type { Doc, Session } from "./doc.ts";
import { round2 } from "./money.ts";
import { sessionCost } from "./session-calc.ts";

/** The month a Session belongs to: the month of the day charging started. */
export function sessionMonth(session: Session): string {
  return monthOf(session.date);
}

/** The Sessions belonging to `month` ("YYYY-MM"), in document order. */
export function sessionsInMonth(doc: Doc, month: string): Session[] {
  return doc.sessions.filter((session) => sessionMonth(session) === month);
}

/** Month total: the exact sum of the month's Session costs, never rounded (display with 2 dp). */
export function monthTotal(doc: Doc, month: string): number {
  return sessionsInMonth(doc, month).reduce((sum, session) => sum + sessionCost(session), 0);
}

/** The month's kWh, 2 dp. */
export function monthKwh(doc: Doc, month: string): number {
  return round2(sessionsInMonth(doc, month).reduce((sum, session) => sum + session.kwh, 0));
}
