// The Statement (UI "Vyúčtování") of one month as a CSV for Czech Excel and
// Google Sheets (docs/spec.md §7).
import type { Doc, HomeSession, Session } from "./doc.ts";
import { formatCost, formatKwh, formatTyped } from "./format.ts";
import {
  effectivePrice,
  formatMonth,
  formatSessionInputs,
  sessionKindLabel,
  sessionModeLabel,
} from "./month-format.ts";
import { monthSessionsInOrder } from "./month-detail.ts";
import { monthKwh, monthTotal } from "./months.ts";
import { roundHalfAwayFromZero } from "./money.ts";
import { sessionCost } from "./session-calc.ts";

export type Statement = {
  /** "vyuctovani-YYYY-MM.csv". */
  fileName: string;
  /** The whole file: UTF-8 BOM, `;` separated, CRLF line endings. */
  csv: string;
  /** Text shared along with the file: `Nabíjení listopad 2026: 123,45 kWh, 497,50 Kč`. */
  shareText: string;
};

const BOM = "﻿";
const HEADER = ["Datum", "Druh", "Způsob", "Detail", "kWh", "Cena za kWh", "Částka", "Poznámka"];

/**
 * The Statement of `month` ("YYYY-MM"): one row per Session, sorted by date
 * then `created`, then after an empty row `Celkem` (Σ kWh, Month total).
 */
export function statement(doc: Doc, month: string): Statement {
  const sessions = monthSessionsInOrder(doc, month);
  const lines = [
    HEADER,
    ...sessions.map(sessionRow),
    [],
    ...summaryRows(doc, month),
  ];
  return {
    fileName: `vyuctovani-${month}.csv`,
    csv: BOM + lines.map((fields) => `${fields.map(quote).join(";")}\r\n`).join(""),
    shareText: `Nabíjení ${formatMonth(month)}: ${formatKwh(monthKwh(doc, month))}, ${formatCost(monthTotal(doc, month))}`,
  };
}

/** Home: mode, Detail, the price snapshot. Public: no mode or Detail, the effective price (empty when free). */
function sessionRow(session: Session): string[] {
  const kindFields =
    session.kind === "public"
      ? ["", "", decimal(session.kwh, 2), optionalDecimal(effectivePrice(session.kwh, session.amount))]
      : [sessionModeLabel(session.mode), detail(session), decimal(session.kwh, 2), decimal(session.price, 2)];
  return [
    csvDate(session.date),
    sessionKindLabel(session.kind),
    ...kindFields,
    decimal(sessionCost(session), 2),
    session.note,
  ];
}

/** `Celkem`: Σ kWh and the Month total, label under Datum. */
function summaryRows(doc: Doc, month: string): string[][] {
  return [["Celkem", "", "", "", decimal(monthKwh(doc, month), 2), "", decimal(monthTotal(doc, month), 2), ""]];
}

/** pct `20 → 80 % · 77 kWh · ztráty 12 %` (the snapshot), meter `1250,5 → 1268,9`, kwh empty. */
function detail(session: HomeSession): string {
  const inputs = formatSessionInputs(session);
  if (session.mode !== "pct") return inputs;
  return `${inputs} · ${formatTyped(session.cap)} kWh · ztráty ${formatTyped(session.loss)} %`;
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

/** Like `decimal` with 2 decimals; `null` gives an empty field. */
function optionalDecimal(value: number | null): string {
  return value === null ? "" : decimal(value, 2);
}

/** RFC 4180: quote a field containing `;`, `"` or a line break, doubling its quotes. */
function quote(field: string): string {
  return /[;"\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}
