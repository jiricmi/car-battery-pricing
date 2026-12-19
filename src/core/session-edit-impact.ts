// The Session editor's sticky before → after panel (docs/spec.md §5.3):
// what saving the form would do to the Session's cost and to its month's
// total. It dry-runs `editSession`, so the panel always matches what
// "Uložit" would store.
import type { CommandContext } from "./context.ts";
import { editSession, type EditSessionInput } from "./commands/edit-session.ts";
import type { Doc } from "./doc.ts";
import { formatCost, formatDecimal, formatKwh } from "./format.ts";
import { formatMonth } from "./month-format.ts";
import { monthTotal, sessionMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** One month touched by the edit. */
export type MonthImpact = {
  /** "YYYY-MM". */
  month: string;
  /** "Celkem 565,00 → 600,05 Kč" (without the month's name). */
  text: string;
};

export type SessionEditImpact =
  | {
      ok: true;
      /** "Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)", the new kWh in brackets. */
      session: string;
      /** The Session's month; when the date moves it, that month and then the new one. */
      months: MonthImpact[];
      /** Shown after saving: "Uloženo · Celkem 565,00 → 600,05 Kč". */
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
  const months = [...new Set([sessionMonth(before), sessionMonth(after)])].map((month) => ({
    month,
    text: `Celkem ${change(monthTotal(doc, month), monthTotal(result.doc, month))}`,
  }));
  return {
    ok: true,
    session: `Nabíjení: ${change(sessionCost(before), sessionCost(after))} (${formatKwh(after.kwh)})`,
    months,
    toast: savedToast(months),
  };
}

function savedToast(months: MonthImpact[]): string {
  if (months.length === 1) return `Uloženo · ${months[0]!.text}`;
  return `Uloženo · ${months.map((m) => `${formatMonth(m.month)}: ${m.text}`).join(", ")}`;
}

/** "565,00 → 600,05 Kč" */
function change(before: number, after: number): string {
  return `${formatDecimal(before, 2)} → ${formatCost(after)}`;
}
