// The Statement (UI "Vyúčtování") of one month as a CSV for Czech Excel and
// Google Sheets (docs/spec.md §7).
import type { Doc, HomeSession, Session } from "./doc.ts";
import { formatCost, formatKwh, formatTyped } from "./format.ts";
import {
  formatMonth,
  formatSessionInputs,
  SESSION_KIND_IN_TEXT,
  sessionKindLabel,
  sessionModeLabel,
} from "./month-format.ts";
import { monthSessionsInOrder } from "./month-detail.ts";
import { monthSums, type MonthSums } from "./month-sums.ts";
import { roundHalfAwayFromZero } from "./money.ts";
import { effectivePrice, sessionCost } from "./session-calc.ts";

export type Statement = {
  /** "vyuctovani-YYYY-MM.csv". */
  fileName: string;
  /** The whole file: UTF-8 BOM, `;` separated, CRLF line endings. */
  csv: string;
  /** Text shared along with the file: `Nabíjení listopad 2026: doma … kWh · … Kč, veřejně …, celkem …`. */
  shareText: string;
};

const BOM = "﻿";
const HEADER = ["Datum", "Druh", "Způsob", "Detail", "kWh", "Cena za kWh", "Částka", "Poznámka"];

/**
 * The Statement of `month` ("YYYY-MM"): one row per Session, sorted by date
 * then `created`, then after an empty row `Doma`, `Veřejně`, `Celkem` (Σ kWh, Σ Částka).
 */
export function statement(doc: Doc, month: string): Statement {
  const sessions = monthSessionsInOrder(doc, month);
  const sums = monthSums(doc, month);
  const lines = [
    HEADER,
    ...sessions.map(sessionRow),
    [],
    ...summaryRows(sums),
  ];
  return {
    fileName: `vyuctovani-${month}.csv`,
    csv: BOM + lines.map((fields) => `${fields.map(quote).join(";")}\r\n`).join(""),
    shareText: shareText(month, sums),
  };
}

/** `Nabíjení listopad 2026: doma 80,00 kWh · 322,40 Kč, veřejně 38,40 kWh · 364,80 Kč, celkem 118,40 kWh · 687,20 Kč` */
function shareText(month: string, sums: MonthSums): string {
  const part = (label: string, kwh: number, cost: number): string => `${label} ${formatKwh(kwh)} · ${formatCost(cost)}`;
  return `Nabíjení ${formatMonth(month)}: ${[
    part(SESSION_KIND_IN_TEXT.home, sums.home.kwh, sums.home.cost),
    part(SESSION_KIND_IN_TEXT.public, sums.public.kwh, sums.public.cost),
    part("celkem", sums.kwh, sums.total),
  ].join(", ")}`;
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

/** `Doma`, `Veřejně`, `Celkem`: Σ kWh and Σ Částka, label under Datum; both kinds always listed. */
function summaryRows(sums: MonthSums): string[][] {
  const row = (label: string, kwh: number, cost: number): string[] =>
    [label, "", "", "", decimal(kwh, 2), "", decimal(cost, 2), ""];
  return [
    row(sessionKindLabel("home"), sums.home.kwh, sums.home.cost),
    row(sessionKindLabel("public"), sums.public.kwh, sums.public.cost),
    row("Celkem", sums.kwh, sums.total),
  ];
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
