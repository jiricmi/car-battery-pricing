// The Statement (UI "Vyúčtování") of one month as a CSV for Czech Excel and
// Google Sheets (docs/spec.md §7).
import type { Doc, Session } from "./doc.ts";
import { formatSessionInputs } from "./month-format.ts";
import { monthSessionsInOrder } from "./month-detail.ts";
import { roundHalfAwayFromZero } from "./money.ts";
import { sessionCost } from "./session-calc.ts";

export type Statement = {
  /** "vyuctovani-YYYY-MM.csv". */
  fileName: string;
  /** The whole file: UTF-8 BOM, `;` separated, CRLF line endings. */
  csv: string;
};

const BOM = "﻿";
const HEADER = ["Datum", "Auto", "Způsob", "Detail", "kWh", "Cena za kWh", "Částka", "Poznámka"];

const MODE_NAMES: Record<Session["mode"], string> = {
  pct: "Procenta baterie",
  kwh: "Odečet",
  meter: "Elektroměr od–do",
};

/** The Statement of `month` ("YYYY-MM"): one row per Session, sorted by date then `created`. */
export function statement(doc: Doc, month: string): Statement {
  const sessions = monthSessionsInOrder(doc, month);
  const lines = [HEADER, ...sessions.map((session) => sessionRow(doc, session))];
  return {
    fileName: `vyuctovani-${month}.csv`,
    csv: BOM + lines.map((fields) => `${fields.map(quote).join(";")}\r\n`).join(""),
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
