// The Session editor's sticky before → after panel (docs/spec.md §5.3):
// what saving the form would do to the Session's cost and to its month,
// including a month that is already paid. It dry-runs `editSession`, so
// the panel always matches what "Uložit" would store.
import type { CommandContext } from "./context.ts";
import { editSession, type EditSessionInput } from "./commands/edit-session.ts";
import type { Doc } from "./doc.ts";
import { formatCost, formatCzk, formatDecimal, formatKwh } from "./format.ts";
import { formatMonth } from "./month-format.ts";
import { monthPayment, monthStatus, type MonthStatus } from "./month-overview.ts";
import { monthTotal, sessionMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** One month touched by the edit. */
export type MonthImpact = {
  /** "YYYY-MM". */
  month: string;
  /** Month total before and after saving, whole CZK. */
  before: number;
  after: number;
  /** The Payment amount, `null` without a Payment. */
  paid: number | null;
  /** The month's status after saving. */
  status: MonthStatus;
  /** "K úhradě: 565 → 600 Kč · zaplaceno 565 → doplatit 35 Kč" (without the month's name). */
  text: string;
};

export type SessionEditImpact =
  | {
      ok: true;
      /** "Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)", the new kWh in brackets. */
      session: string;
      /** The Session's month; when the date moves it, that month and then the new one. */
      months: MonthImpact[];
      /** Shown after saving: "Uloženo · K úhradě 565 → 600 Kč". */
      toast: string;
    }
  /** The form can't be saved: the Session as it is now, and why. */
  | { ok: false; session: string; error: string };

/** What saving `input` would change, or why it can't be saved. */
export function sessionEditImpact(doc: Doc, input: EditSessionInput, ctx: CommandContext): SessionEditImpact {
  const before = doc.sessions.find((session) => session.id === input.id);
  if (!before) return { ok: false, session: "", error: "Nabíjení už neexistuje." };

  const result = editSession(doc, input, ctx);
  if (!result.ok) {
    return {
      ok: false,
      session: `Nabíjení: ${formatCost(sessionCost(before))} (${formatKwh(before.kwh)})`,
      error: result.error,
    };
  }

  const after = result.doc.sessions.find((session) => session.id === input.id)!;
  const months = [...new Set([sessionMonth(before), sessionMonth(after)])].map((month) =>
    monthImpact(doc, result.doc, month),
  );
  return {
    ok: true,
    session: `Nabíjení: ${formatDecimal(sessionCost(before), 2)} → ${formatCost(sessionCost(after))} (${formatKwh(after.kwh)})`,
    months,
    toast: savedToast(months),
  };
}

function monthImpact(before: Doc, after: Doc, month: string): MonthImpact {
  const impact = {
    month,
    before: monthTotal(before, month),
    after: monthTotal(after, month),
    paid: monthPayment(after, month)?.amount ?? null,
    status: monthStatus(after, month),
  };
  return { ...impact, text: monthText(impact) };
}

function monthText({ before, after, paid, status }: Omit<MonthImpact, "text" | "month">): string {
  const total = `K úhradě: ${totalChange(before, after)}`;
  if (paid === null) return total;
  return `${total} · zaplaceno ${formatDecimal(paid, 0)} → ${againstPayment(status)}`;
}

function againstPayment(status: MonthStatus): string {
  switch (status.kind) {
    case "underpaid":
      return `doplatit ${formatCzk(status.amount)}`;
    case "overpaid":
      return `přeplaceno ${formatCzk(status.amount)}`;
    default:
      return "beze změny proti platbě";
  }
}

function savedToast(months: MonthImpact[]): string {
  if (months.length === 1) return `Uloženo · K úhradě ${totalChange(months[0]!.before, months[0]!.after)}`;
  const changes = months.map((m) => `${formatMonth(m.month)}: ${totalChange(m.before, m.after)}`);
  return `Uloženo · K úhradě ${changes.join(", ")}`;
}

/** "565 → 600 Kč" */
function totalChange(before: number, after: number): string {
  return `${formatDecimal(before, 0)} → ${formatCzk(after)}`;
}
