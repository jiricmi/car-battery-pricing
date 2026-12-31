// The Session editor's sticky before → after panel (docs/spec.md §5.3):
// what saving the form would do to the Session's cost and to its month's
// Home / Public sums and total. It dry-runs `editSession`, so the panel
// always matches what "Uložit" would store.
import type { Rejection } from "./command.ts";
import type { CommandContext } from "./context.ts";
import { editSession, type EditSessionInput } from "./commands/edit-session.ts";
import type { Doc, Session } from "./doc.ts";
import { formatCost, formatDecimal, formatKwh } from "./format.ts";
import { ESTIMATE_MARK, formatMarkedCost, formatMonthTitle, isEstimate, SESSION_KINDS, sessionKindLabel } from "./month-format.ts";
import { monthSums } from "./month-sums.ts";
import { sessionMonth } from "./months.ts";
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
       * on a kind change "Nabíjení: Doma 208,51 Kč → Veřejně 494,95 Kč (51,74 kWh)",
       * an Estimate marked "≈ 545,60 Kč odhad".
       */
      session: string;
      /** The Session's month; when the date moves it, that month and then the new one. */
      months: MonthImpact[];
      /** Shown after saving: "Uloženo · Prosinec 2026: Celkem 964,80 → 1 251,24 Kč". */
      toast: string;
    }
  /** The form can't be saved: the Session as it is now, and why. */
  | (Rejection & { session: string });

/** What saving `input` would change, or why it can't be saved. */
export function sessionEditImpact(doc: Doc, input: EditSessionInput, ctx: CommandContext): SessionEditImpact {
  const before = doc.sessions.find((session) => session.id === input.id);
  if (!before) return { ok: false, session: "", error: "Nabíjení už neexistuje." };

  const result = editSession(doc, input, ctx);
  if (!result.ok) {
    return {
      ...result,
      session: `Nabíjení: ${panelCost(before)} (${formatKwh(before.kwh)})`,
    };
  }

  const after = result.doc.sessions.find((session) => session.id === input.id)!;
  const months = [...new Set([sessionMonth(before), sessionMonth(after)])].map((month) => {
    const sumsBefore = monthSums(doc, month);
    const sumsAfter = monthSums(result.doc, month);
    const kinds = SESSION_KINDS.filter(({ kind }) => displayedChange(sumsBefore[kind].cost, sumsAfter[kind].cost)).map(
      ({ kind, label }) => `${label} ${formatCostChange(sumsBefore[kind].cost, sumsAfter[kind].cost)}`,
    );
    return { month, kinds, total: `Celkem ${formatCostChange(sumsBefore.total, sumsAfter.total)}` };
  });
  return {
    ok: true,
    session: sessionLine(before, after),
    months: months.map(({ month, kinds, total }) => ({ month, text: [...kinds, total].join(" · ") })),
    toast: `Uloženo · ${months.map(({ month, total }) => `${formatMonthTitle(month)}: ${total}`).join(", ")}`,
  };
}

/**
 * "Nabíjení: 208,51 → 243,29 Kč (60,37 kWh)"; a free side or an Estimate in
 * full, "364,80 Kč → zdarma", "≈ 545,60 Kč odhad → 512,30 Kč"; with the
 * kinds when it changes.
 */
function sessionLine(before: Session, after: Session): string {
  const isPlain = (session: Session): boolean => sessionCost(session) !== 0 && !isEstimate(session);
  let costs: string;
  if (before.kind !== after.kind) {
    costs = `${sessionKindLabel(before.kind)} ${panelCost(before)} → ${sessionKindLabel(after.kind)} ${panelCost(after)}`;
  } else if (isPlain(before) && isPlain(after)) {
    costs = formatCostChange(sessionCost(before), sessionCost(after));
  } else {
    costs = `${panelCost(before)} → ${panelCost(after)}`;
  }
  return `Nabíjení: ${costs} (${formatKwh(after.kwh)})`;
}

/** "512,30 Kč", "zdarma", an Estimate "≈ 545,60 Kč odhad". */
function panelCost(session: Session): string {
  return `${formatMarkedCost(session)}${isEstimate(session) ? ` ${ESTIMATE_MARK}` : ""}`;
}

/** "565,00 → 600,05 Kč" */
function formatCostChange(before: number, after: number): string {
  return `${formatDecimal(before, 2)} → ${formatCost(after)}`;
}

/** The costs differ as shown, at 2 dp, so a kind never shows "X → X". */
function displayedChange(before: number, after: number): boolean {
  return formatDecimal(before, 2) !== formatDecimal(after, 2);
}
