// The Měsíce month list (docs/spec.md §5.2).
import { currentMonth } from "./dates.ts";
import type { Doc } from "./doc.ts";
import { monthSums, type MonthSums } from "./month-sums.ts";
import { sessionMonth } from "./months.ts";

/** One month of the list with its sums (total, Home, Public). */
export type MonthSummary = {
  /** "YYYY-MM". */
  month: string;
} & MonthSums;

export type MonthList = {
  /** The current month, always shown, even without Sessions. */
  current: MonthSummary;
  /** The other months with Sessions, newest first. */
  others: MonthSummary[];
};

/** The month list of Měsíce at `now`: the current month, then the other months with Sessions. */
export function listMonths(doc: Doc, now: Date): MonthList {
  const current = currentMonth(now);
  const others = [...new Set(doc.sessions.map(sessionMonth))]
    .filter((month) => month !== current)
    // "YYYY-MM" strings sort in calendar order.
    .sort()
    .reverse();
  return { current: summary(doc, current), others: others.map((month) => summary(doc, month)) };
}

function summary(doc: Doc, month: string): MonthSummary {
  return { month, ...monthSums(doc, month) };
}
