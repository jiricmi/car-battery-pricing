// Czech display of months, days, Session modes, inputs and costs
// (docs/spec.md §2, §5.2).
import type { HomeSession, Session, SessionKind, SessionMode } from "./doc.ts";
import { formatCost, formatTyped } from "./format.ts";
import { sessionCost } from "./session-calc.ts";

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

/** "2026-11" → "Listopad 2026", for headings, list rows and toasts. */
export function formatMonthTitle(month: string): string {
  const name = formatMonth(month);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "2026-12-05" → "5. 12. 2026". */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

/** The Session modes in the order of the mode switch, with their labels. */
export const SESSION_MODES: readonly { mode: SessionMode; label: string }[] = [
  { mode: "pct", label: "Procenta baterie" },
  { mode: "kwh", label: "Odečet" },
  { mode: "meter", label: "Elektroměr od–do" },
];

/** The Session kinds in the order of the kind switch, with their labels. */
export const SESSION_KINDS: readonly { kind: SessionKind; label: string }[] = [
  { kind: "home", label: "Doma" },
  { kind: "public", label: "Veřejně" },
];

/** "Doma" or "Veřejně". */
export function sessionKindLabel(kind: SessionKind): string {
  return SESSION_KINDS.find((candidate) => candidate.kind === kind)!.label;
}

/** "Procenta baterie", "Odečet" or "Elektroměr od–do". */
export function sessionModeLabel(mode: SessionMode): string {
  return SESSION_MODES.find((candidate) => candidate.mode === mode)!.label;
}

/** A Session's inputs as typed (meter readings like on the meter, ungrouped): pct "20 → 80 %", meter "1250,5 → 1268,9", kwh "". */
export function formatSessionInputs(session: HomeSession): string {
  switch (session.mode) {
    case "pct":
      return `${formatTyped(session.p1)} → ${formatTyped(session.p2)} %`;
    case "meter":
      return `${formatTyped(session.start)} → ${formatTyped(session.end)}`;
    case "kwh":
      return "";
  }
}

/** A Session cost for display: "208,51 Kč", or "zdarma" for a free Public Session. */
export function formatSessionCost(session: Session): string {
  return session.kind === "public" ? formatAmount(session.amount) : formatCost(sessionCost(session));
}

/** A Public amount for display: "494,95 Kč", 0 → "zdarma". */
export function formatAmount(amount: number): string {
  return amount === 0 ? "zdarma" : formatCost(amount);
}

/** Effective price of a Public Session, amount / kWh (display only); `null` when free. */
export function effectivePrice(kwh: number, amount: number): number | null {
  return amount === 0 ? null : amount / kwh;
}
