// Czech display of months, days, Session inputs and month statuses
// (docs/spec.md §2, §5.2).
import type { Session } from "./doc.ts";
import { formatCzk } from "./format.ts";
import type { MonthStatus } from "./month-overview.ts";

/** The status shown in the month list: "Nezaplaceno", "Doplatit 35 Kč", ... */
export function monthStatusLabel(status: MonthStatus): string {
  switch (status.kind) {
    case "unpaid":
      return "Nezaplaceno";
    case "paid":
      return "Zaplaceno";
    case "underpaid":
      return `Doplatit ${formatCzk(status.amount)}`;
    case "overpaid":
      return `Přeplaceno ${formatCzk(status.amount)}`;
  }
}

const MONTH_NAMES = [
  "leden",
  "únor",
  "březen",
  "duben",
  "květen",
  "červen",
  "červenec",
  "srpen",
  "září",
  "říjen",
  "listopad",
  "prosinec",
] as const;

/** "2026-11" → "listopad 2026". */
export function formatMonth(month: string): string {
  const [year, number] = month.split("-");
  return `${MONTH_NAMES[Number(number) - 1] ?? number} ${year}`;
}

/** "2026-12-05" → "5. 12. 2026". */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

// Meter readings read like on the meter: "1250,5", not "1 250,5".
const plain = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 6, useGrouping: false });

/** A Session's inputs as typed: pct "20 → 80 %", meter "1250,5 → 1268,9", kwh "". */
export function formatSessionInputs(session: Session): string {
  switch (session.mode) {
    case "pct":
      return `${plain.format(session.p1)} → ${plain.format(session.p2)} %`;
    case "meter":
      return `${plain.format(session.start)} → ${plain.format(session.end)}`;
    case "kwh":
      return "";
  }
}
