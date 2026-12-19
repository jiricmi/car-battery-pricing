// The Měsíce month list (docs/spec.md §5.2).
import type { Doc } from "./doc.ts";
import { monthKwh, monthTotal, sessionMonth } from "./months.ts";

/** One row of the month list. */
export type MonthSummary = {
  /** "YYYY-MM". */
  month: string;
  /** 2 dp. */
  kwh: number;
  /** Month total, unrounded (display with 2 dp). */
  total: number;
};

/** The months with Sessions, newest first. */
function listedMonths(doc: Doc): string[] {
  const months = new Set(doc.sessions.map(sessionMonth));
  // "YYYY-MM" strings sort in calendar order.
  return [...months].sort().reverse();
}

/** The month list of Měsíce, newest first. */
export function listMonths(doc: Doc): MonthSummary[] {
  return listedMonths(doc).map((month) => ({
    month,
    kwh: monthKwh(doc, month),
    total: monthTotal(doc, month),
  }));
}
