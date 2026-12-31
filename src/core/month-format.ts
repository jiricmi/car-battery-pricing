// Czech display of months, Session modes, inputs and costs
// (docs/spec.md §2, §5.2).
import type { HomeSession, Session, SessionKind, SessionMode } from "./doc.ts";
import { formatCost, formatEstimate, formatTyped } from "./format.ts";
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

/** The kinds within a sentence: "Zapsáno doma", "38,40 kWh · veřejně". */
export const SESSION_KIND_IN_TEXT: Readonly<Record<SessionKind, string>> = { home: "doma", public: "veřejně" };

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

/** A Session cost with the mark of an Estimate: "≈ 545,60 Kč", otherwise as `formatSessionCost`. */
export function formatMarkedCost(session: Session): string {
  return formatPreviewCost(session.kind, sessionCost(session), isEstimate(session));
}

/** The same for a Session that isn't stored yet. */
export function formatPreviewCost(kind: SessionKind, cost: number, estimate: boolean): string {
  if (estimate) return formatEstimate(cost);
  return kind === "public" ? formatAmount(cost) : formatCost(cost);
}

/** The word that marks an Estimate next to its amount. */
export const ESTIMATE_MARK = "odhad";

export function isEstimate(session: Session): boolean {
  return session.kind === "public" && session.estimate;
}

/** A Public amount for display: "494,95 Kč", 0 → "zdarma". */
function formatAmount(amount: number): string {
  return amount === 0 ? "zdarma" : formatCost(amount);
}

