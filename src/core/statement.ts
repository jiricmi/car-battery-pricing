// The Statement (UI "Vyúčtování") of one month as a CSV for Czech Excel and
// Google Sheets (docs/spec.md §7).
import type { Doc, Session } from "./doc.ts";
import { formatCzk, formatKwh } from "./format.ts";
import { formatMonth, formatSessionInputs } from "./month-format.ts";
import { monthSessionsInOrder } from "./month-detail.ts";
import { monthDifference, monthPayment } from "./month-overview.ts";
import { monthKwh, monthTotal } from "./months.ts";
import { roundHalfAwayFromZero } from "./money.ts";
import { sessionCost } from "./session-calc.ts";

export type Statement = {
  /** "vyuctovani-YYYY-MM.csv". */
  fileName: string;
  /** The whole file: UTF-8 BOM, `;` separated, CRLF line endings. */
  csv: string;
  /** Text shared along with the file: `Nabíjení listopad 2026: 123,45 kWh, 498 Kč`. */
  shareText: string;
};

const BOM = "﻿";
const HEADER = ["Datum", "Auto", "Způsob", "Detail", "kWh", "Cena za kWh", "Částka", "Poznámka"];

const MODE_NAMES: Record<Session["mode"], string> = {
  pct: "Procenta baterie",
  kwh: "Odečet",
  meter: "Elektroměr od–do",
};

/**
 * The Statement of `month` ("YYYY-MM"): one row per Session, sorted by date
 * then `created`, then after an empty row `Celkem` (Σ kWh, Σ Částka),
 * `K úhradě` (Month total) and, with a Payment, `Zaplaceno dne` and `Rozdíl`.
 */
export function statement(doc: Doc, month: string): Statement {
  const sessions = monthSessionsInOrder(doc, month);
  const lines = [
    HEADER,
    ...sessions.map((session) => sessionRow(doc, session)),
    [],
    ...summaryRows(doc, month, sessions),
  ];
  return {
    fileName: `vyuctovani-${month}.csv`,
    csv: BOM + lines.map((fields) => `${fields.map(quote).join(";")}\r\n`).join(""),
    shareText: `Nabíjení ${formatMonth(month)}: ${formatKwh(monthKwh(doc, month))}, ${formatCzk(monthTotal(doc, month))}`,
  };
}

function sessionRow(doc: Doc, session: Session): string[] {
  return [
    csvDate(session.date),
    doc.cars.find((car) => car.id === session.carId)?.name ?? "",
    MODE_NAMES[session.mode],
    detail(session),
    decimal(session.kwh, 2),
    decimal(session.price, 2),
    decimal(sessionCost(session), 2),
    session.note,
  ];
}

function summaryRows(doc: Doc, month: string, sessions: Session[]): string[][] {
  const costs = sessions.reduce((sum, session) => sum + sessionCost(session), 0);
  const rows = [
    summaryRow("Celkem", { kwh: decimal(monthKwh(doc, month), 2), amount: decimal(costs, 2) }),
    summaryRow("K úhradě", { amount: decimal(monthTotal(doc, month), 0) }),
  ];
  const payment = monthPayment(doc, month);
  if (payment) {
    rows.push(
      summaryRow("Zaplaceno dne", { date: csvDate(payment.date), amount: decimal(payment.amount, 0) }),
      summaryRow("Rozdíl", { amount: decimal(monthDifference(doc, month), 0) }),
    );
  }
  return rows;
}

/** A summary row: label under Datum, values under Auto, kWh and Částka. */
function summaryRow(label: string, values: { date?: string; kwh?: string; amount: string }): string[] {
  return [label, values.date ?? "", "", "", values.kwh ?? "", "", values.amount, ""];
}

/** pct `20 → 80 % · 77 kWh · ztráty 12 %` (the snapshot), meter `1250,5 → 1268,9`, kwh empty. */
function detail(session: Session): string {
  const inputs = formatSessionInputs(session);
  if (session.mode !== "pct") return inputs;
  return `${inputs} · ${plain(session.cap)} kWh · ztráty ${plain(session.loss)} %`;
}

/** "2026-11-30" → "30.11.2026". */
function csvDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

/** Decimal comma, no thousands separator, exactly `decimals` decimals: 1234.5 → "1234,50". */
function decimal(value: number, decimals: number): string {
  return roundHalfAwayFromZero(value, decimals).toFixed(decimals).replace(".", ",");
}

/** A number as typed, without padding: 52.5 → "52,5". */
function plain(value: number): string {
  return String(value).replace(".", ",");
}

/** RFC 4180: quote a field containing `;`, `"` or a line break, doubling its quotes. */
function quote(field: string): string {
  return /[;"\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}
