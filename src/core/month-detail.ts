// The month detail of Měsíce (docs/spec.md §5.2): its Sessions as display
// rows and its totals.
import type { Doc, Session, SessionKind } from "./doc.ts";
import { formatKwh, formatPricePerKwh } from "./format.ts";
import { effectivePrice, formatSessionCost, formatSessionInputs } from "./month-format.ts";
import { monthKwh, monthTotal, sessionsInMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** One Session row of the month detail. */
export type MonthSessionRow = {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  kind: SessionKind;
  /**
   * The detail line: Home "20 → 80 % · 51,74 kWh · 4,03 Kč/kWh" (meter
   * readings, or just kWh and price in kwh mode); Public "38,40 kWh ·
   * 9,50 Kč/kWh · veřejně", without the price when free.
   */
  detail: string;
  /** Session cost, unrounded. */
  cost: number;
  /** "208,51 Kč", or "zdarma" for a free Public Session. */
  costText: string;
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
  /** Month total, unrounded (display with 2 dp). */
  total: number;
};

export function monthDetail(doc: Doc, month: string): MonthDetail {
  return {
    month,
    sessions: monthSessionsInOrder(doc, month).map(sessionRow),
    kwh: monthKwh(doc, month),
    total: monthTotal(doc, month),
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

function sessionRow(session: Session): MonthSessionRow {
  return {
    id: session.id,
    date: session.date,
    kind: session.kind,
    detail: detailLine(session),
    cost: sessionCost(session),
    costText: formatSessionCost(session),
    note: session.note,
    edited: session.updated !== undefined,
    session,
  };
}

function detailLine(session: Session): string {
  if (session.kind === "public") {
    const effective = effectivePrice(session.kwh, session.amount);
    return [formatKwh(session.kwh), effective === null ? "" : formatPricePerKwh(effective), "veřejně"]
      .filter((part) => part !== "")
      .join(" · ");
  }
  return [formatSessionInputs(session), formatKwh(session.kwh), formatPricePerKwh(session.price)]
    .filter((part) => part !== "")
    .join(" · ");
}
