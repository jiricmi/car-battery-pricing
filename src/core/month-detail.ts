// The month detail of Měsíce (docs/spec.md §5.2): its Sessions as display
// rows, its totals and status, and what can be done with its Payment.
import { carName } from "./cars.ts";
import type { Doc, Session, SessionMode } from "./doc.ts";
import { monthStatus, type MonthStatus } from "./month-overview.ts";
import { formatSessionInputs } from "./month-format.ts";
import { monthKwh, monthTotal, sessionsInMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** One Session row of the month detail. */
export type MonthSessionRow = {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  carName: string;
  mode: SessionMode;
  /** The inputs: pct "20 → 80 %", meter "1250,5 → 1268,9", kwh "". */
  detail: string;
  /** 2 dp. */
  kwh: number;
  /** Price per kWh snapshot. */
  price: number;
  /** kwh × price, unrounded (display with 2 dp). */
  cost: number;
  note: string;
  /** Edited after logging ("upraveno"). */
  edited: boolean;
  /** The stored Session, e.g. to open it in the Session editor. */
  session: Session;
};

export type MonthDetail = {
  /** "YYYY-MM". */
  month: string;
  /** Sorted by date, then by `created`. */
  sessions: MonthSessionRow[];
  /** 2 dp. */
  kwh: number;
  /** Month total, whole CZK. */
  total: number;
  /** The Payment, if any, is in the status. */
  status: MonthStatus;
  /** "Označit jako zaplacené" is offered: no Payment yet and some Sessions. */
  canMarkPaid: boolean;
};

export function monthDetail(doc: Doc, month: string): MonthDetail {
  const sessions = monthSessionsInOrder(doc, month);
  const status = monthStatus(doc, month);
  return {
    month,
    sessions: sessions.map((session) => sessionRow(doc, session)),
    kwh: monthKwh(doc, month),
    total: monthTotal(doc, month),
    status,
    canMarkPaid: status.kind === "unpaid" && sessions.length > 0,
  };
}

/** The month's Sessions sorted by date, then by `created` (as in the detail and the Statement). */
export function monthSessionsInOrder(doc: Doc, month: string): Session[] {
  // "YYYY-MM-DD" dates and UTC ISO timestamps both compare in time order as strings.
  return [...sessionsInMonth(doc, month)].sort(
    (a, b) => compare(a.date, b.date) || compare(a.created, b.created),
  );
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sessionRow(doc: Doc, session: Session): MonthSessionRow {
  return {
    id: session.id,
    date: session.date,
    carName: carName(doc, session.carId),
    mode: session.mode,
    detail: formatSessionInputs(session),
    kwh: session.kwh,
    price: session.price,
    cost: sessionCost(session),
    note: session.note,
    edited: session.updated !== undefined,
    session,
  };
}
