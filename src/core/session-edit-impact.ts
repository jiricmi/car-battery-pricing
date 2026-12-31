// What saving the Session editor's form would do to the Session's cost and
// to its months' Home / Public sums and totals (docs/spec.md §5.3). It
// dry-runs `editSession`, so it always matches what "Uložit" would store.
import type { Rejection } from "./command.ts";
import type { CommandContext } from "./context.ts";
import { editSession, type EditSessionInput } from "./commands/edit-session.ts";
import type { Doc, Session, SessionKind } from "./doc.ts";
import { formatCost, formatDecimal } from "./format.ts";
import { formatMonthTitle, formatPreviewCost, isEstimate, SESSION_KINDS, sessionKindLabel } from "./month-format.ts";
import { monthSums } from "./month-sums.ts";
import { sessionMonth } from "./months.ts";
import { sessionCost } from "./session-calc.ts";

/** The Session on one side of the edit. */
export type SessionSide = {
  kind: SessionKind;
  /** Unrounded. */
  cost: number;
  estimate: boolean;
  /** 2 dp. */
  kwh: number;
};

/** A sum on both sides of the edit, unrounded. */
export type CostChange = { before: number; after: number };

/** One month touched by the edit. */
export type MonthImpact = {
  /** "YYYY-MM". */
  month: string;
  /** The kinds whose sum changes as displayed, at 2 dp. */
  kinds: ({ kind: SessionKind } & CostChange)[];
  /** Month total, also when it stays the same. */
  total: CostChange;
};

export type SessionEditImpact =
  | {
      ok: true;
      before: SessionSide;
      after: SessionSide;
      /** The Session's month; when the date moves it, that month and then the new one. */
      months: MonthImpact[];
    }
  /** The form can't be saved: the Session as it is now (`null` = it no longer exists), and why. */
  | (Rejection & { before: SessionSide | null });

/** What saving `input` would change, or why it can't be saved. */
export function sessionEditImpact(doc: Doc, input: EditSessionInput, ctx: CommandContext): SessionEditImpact {
  const before = doc.sessions.find((session) => session.id === input.id);
  const result = editSession(doc, input, ctx);
  if (!result.ok) return { ...result, before: before ? side(before) : null };

  // An edit is only accepted for a Session that exists.
  const [stored, edited] = [before!, result.doc.sessions.find((session) => session.id === input.id)!];
  const months = [...new Set([sessionMonth(stored), sessionMonth(edited)])].map((month): MonthImpact => {
    const [sumsBefore, sumsAfter] = [monthSums(doc, month), monthSums(result.doc, month)];
    return {
      month,
      kinds: SESSION_KINDS.map(({ kind }) => ({ kind, before: sumsBefore[kind].cost, after: sumsAfter[kind].cost })).filter(isDisplayed),
      total: { before: sumsBefore.total, after: sumsAfter.total },
    };
  });
  return { ok: true, before: side(stored), after: side(edited), months };
}

function side(session: Session): SessionSide {
  return { kind: session.kind, cost: sessionCost(session), estimate: isEstimate(session), kwh: session.kwh };
}

/** The costs differ as shown, at 2 dp, so nothing shows as "X → X". */
function isDisplayed({ before, after }: CostChange): boolean {
  return formatDecimal(before, 2) !== formatDecimal(after, 2);
}

/**
 * Under the new cost: "předtím 208,51 Kč", "předtím ≈ 545,60 Kč" for an
 * Estimate, with the kind when the form's `kind` is another one; "beze
 * změny" when the cost stays. "" for a Session that no longer exists.
 */
export function previousCostText(impact: SessionEditImpact, kind: SessionKind): string {
  const { before } = impact;
  if (before === null) return "";
  const kindChanged = before.kind !== kind;
  if (impact.ok && !kindChanged && !isDisplayed({ before: before.cost, after: impact.after.cost })) return "beze změny";
  const cost = formatPreviewCost(before.kind, before.cost, before.estimate);
  return `předtím ${kindChanged ? `${sessionKindLabel(before.kind)} ` : ""}${cost}`;
}

/** After saving: "Uloženo · Prosinec 2026: Celkem 964,80 → 1 251,24 Kč", both months when the date moves it. */
export function editedToast(months: readonly MonthImpact[]): string {
  return `Uloženo · ${months.map(({ month, total }) => `${formatMonthTitle(month)}: Celkem ${formatCostChange(total)}`).join(", ")}`;
}

/** "565,00 → 600,05 Kč" */
export function formatCostChange({ before, after }: CostChange): string {
  return `${formatDecimal(before, 2)} → ${formatCost(after)}`;
}
