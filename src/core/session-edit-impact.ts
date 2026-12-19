// The Session editor's sticky before → after panel (docs/spec.md §5.3):
// what saving the form would do to the Session's cost and to its month's
// Home / Public sums and total. It dry-runs `editSession`, so the panel
// always matches what "Uložit" would store.
import type { CommandContext } from "./context.ts";
import { editSession, type EditSessionInput } from "./commands/edit-session.ts";
import type { Doc, Session, SessionKind } from "./doc.ts";
import { formatCost, formatDecimal, formatKwh } from "./format.ts";
import { formatMonth, formatSessionCost, SESSION_KINDS, sessionKindLabel } from "./month-format.ts";
import { monthTotal, sessionMonth, sessionsInMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** One month touched by the edit. */
export type MonthImpact = {
  /** "YYYY-MM". */
  month: string;
  /**
   * Without the month's name: the kinds whose sum changes, then always the
   * Month total, "Doma 600,00 → 391,49 Kč · Celkem 964,80 → 1 251,24 Kč".
   */
  text: string;
};

export type SessionEditImpact =
  | {
      ok: true;
      /**
       * "Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)", the new kWh in brackets;
       * on a kind change "Nabíjení: Doma 208,51 Kč → Veřejně 494,95 Kč (51,74 kWh)".
       */
      session: string;
      /** The Session's month; when the date moves it, that month and then the new one. */
      months: MonthImpact[];
      /** Shown after saving: "Uloženo · Prosinec 2026: Celkem 964,80 → 1 251,24 Kč". */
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
  const months = [...new Set([sessionMonth(before), sessionMonth(after)])];
  const totals = months.map((month) => `Celkem ${change(monthTotal(doc, month), monthTotal(result.doc, month))}`);
  return {
    ok: true,
    session: sessionLine(before, after),
    months: months.map((month, index) => ({
      month,
      text: [...kindChanges(doc, result.doc, month), totals[index]!].join(" · "),
    })),
    toast: `Uloženo · ${months.map((month, index) => `${monthTitle(month)}: ${totals[index]}`).join(", ")}`,
  };
}

/** "Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)"; with the kinds when it changes. */
function sessionLine(before: Session, after: Session): string {
  const costs =
    before.kind === after.kind
      ? change(sessionCost(before), sessionCost(after))
      : `${sessionKindLabel(before.kind)} ${formatSessionCost(before)} → ${sessionKindLabel(after.kind)} ${formatSessionCost(after)}`;
  return `Nabíjení: ${costs} (${formatKwh(after.kwh)})`;
}

/** "Doma 600,00 → 391,49 Kč" for each kind whose sum in `month` changes. */
function kindChanges(before: Doc, after: Doc, month: string): string[] {
  return SESSION_KINDS.flatMap(({ kind, label }) => {
    const sumBefore = kindSum(before, month, kind);
    const sumAfter = kindSum(after, month, kind);
    return sumBefore === sumAfter ? [] : [`${label} ${change(sumBefore, sumAfter)}`];
  });
}

/** The exact sum of one kind's Session costs in `month`. */
function kindSum(doc: Doc, month: string, kind: SessionKind): number {
  return sessionsInMonth(doc, month)
    .filter((session) => session.kind === kind)
    .reduce((sum, session) => sum + sessionCost(session), 0);
}

/** "2026-12" → "Prosinec 2026". */
function monthTitle(month: string): string {
  const name = formatMonth(month);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "565,00 → 600,05 Kč" */
function change(before: number, after: number): string {
  return `${formatDecimal(before, 2)} → ${formatCost(after)}`;
}
