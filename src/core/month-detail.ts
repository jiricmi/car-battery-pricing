// The month detail of Měsíce (docs/spec.md §5.2): its Sessions as display
// rows and its totals.
import type { Doc, Session, SessionKind } from "./doc.ts";
import { formatDay, formatKwh, formatPower, formatPricePerKwh } from "./format.ts";
import { ESTIMATE_MARK, formatMarkedCost, formatSessionInputs, SESSION_KIND_IN_TEXT } from "./month-format.ts";
import { monthSums, type MonthSums } from "./month-sums.ts";
import { sessionsInMonth } from "./months.ts";
import { effectivePrice, sessionCost } from "./session-calc.ts";

/** One Session row of the month detail. */
export type MonthSessionRow = {
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  /**
   * The date line: Home "5. 12. 2026"; Public with its Place
   * "5. 12. 2026 · Humpolec, Shell u D1", without one "5. 12. 2026 · veřejně".
   */
  dateLine: string;
  kind: SessionKind;
  /**
   * The detail line: Home "20 → 80 % · 51,74 kWh · 4,03 Kč/kWh" (meter
   * readings, or just kWh and price in kwh mode); Public "38,40 kWh ·
   * 9,50 Kč/kWh · Shell · 150 kW", without the price when free and
   * without the Operator or Rated power when not filled in; an Estimate
   * ends with "odhad".
   */
  detail: string;
  /** Session cost, unrounded. */
  cost: number;
  /** "208,51 Kč", "≈ 545,60 Kč" for an Estimate, "zdarma" for a free Public Session. */
  costText: string;
  note: string;
  /** Edited after logging ("upraveno"). */
  edited: boolean;
  /** The stored Session, e.g. to open it in the Session editor. */
  session: Session;
};

/** The month's Sessions and its sums (total, Home, Public). */
export type MonthDetail = {
  /** "YYYY-MM". */
  month: string;
  /** Sorted by date, then by `created`. */
  sessions: MonthSessionRow[];
} & MonthSums;

export function monthDetail(doc: Doc, month: string): MonthDetail {
  return {
    month,
    sessions: monthSessionsInOrder(doc, month).map(sessionRow),
    ...monthSums(doc, month),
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
    dateLine: dateLine(session),
    kind: session.kind,
    detail: detailLine(session),
    cost: sessionCost(session),
    costText: formatMarkedCost(session),
    note: session.note,
    edited: session.updated !== undefined,
    session,
  };
}

function dateLine(session: Session): string {
  const day = formatDay(session.date);
  if (session.kind === "home") return day;
  return joinDetail(day, session.place === "" ? SESSION_KIND_IN_TEXT.public : session.place);
}

function detailLine(session: Session): string {
  if (session.kind === "public") {
    const effective = effectivePrice(session.kwh, session.amount);
    return joinDetail(
      formatKwh(session.kwh),
      effective === null ? "" : formatPricePerKwh(effective),
      session.operator,
      session.power === null ? "" : formatPower(session.power),
      session.estimate ? ESTIMATE_MARK : "",
    );
  }
  return joinDetail(formatSessionInputs(session), formatKwh(session.kwh), formatPricePerKwh(session.price));
}

/** The non-empty parts joined with " · ". */
function joinDetail(...parts: string[]): string {
  return parts.filter((part) => part !== "").join(" · ");
}
