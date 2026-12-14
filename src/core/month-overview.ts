// The Měsíce view of the document: which months are listed, each month's
// status against its Payment, and Outstanding (docs/spec.md §4, §5.2).
import type { Doc, Payment } from "./doc.ts";
import { monthKwh, monthTotal, sessionMonth } from "./months.ts";

/**
 * Where a month stands against its Payment:
 * - `unpaid`: no Payment (UI `Nezaplaceno`);
 * - `paid`: the Payment covers the Month total exactly (`Zaplaceno`);
 * - `underpaid`: the month was edited up after paying, `amount` is still
 *   owed (`Doplatit X Kč`);
 * - `overpaid`: the month was edited down after paying, `amount` was paid
 *   too much (`Přeplaceno X Kč`).
 *
 * `amount` is whole CZK, always positive.
 */
export type MonthStatus =
  | { kind: "unpaid" }
  | { kind: "paid"; payment: Payment }
  | { kind: "underpaid"; payment: Payment; amount: number }
  | { kind: "overpaid"; payment: Payment; amount: number };

/** One row of the month list. */
export type MonthSummary = {
  /** "YYYY-MM". */
  month: string;
  /** 2 dp. */
  kwh: number;
  /** Month total, whole CZK. */
  total: number;
  status: MonthStatus;
};

/** The month's Payment, if it has one. */
export function monthPayment(doc: Doc, month: string): Payment | undefined {
  return doc.payments.find((payment) => payment.month === month);
}

/** How the month stands against its Payment. */
export function monthStatus(doc: Doc, month: string): MonthStatus {
  const payment = monthPayment(doc, month);
  if (!payment) return { kind: "unpaid" };
  const difference = monthTotal(doc, month) - payment.amount;
  if (difference > 0) return { kind: "underpaid", payment, amount: difference };
  if (difference < 0) return { kind: "overpaid", payment, amount: -difference };
  return { kind: "paid", payment };
}

/**
 * Month difference in whole CZK: Month total − Payment amount, or the whole
 * Month total without a Payment. Negative when overpaid.
 */
export function monthDifference(doc: Doc, month: string): number {
  return monthTotal(doc, month) - (monthPayment(doc, month)?.amount ?? 0);
}

/** The months to list: those with Sessions or a Payment, newest first. */
export function listedMonths(doc: Doc): string[] {
  const months = new Set<string>();
  for (const session of doc.sessions) months.add(sessionMonth(session));
  for (const payment of doc.payments) months.add(payment.month);
  // "YYYY-MM" strings sort in calendar order.
  return [...months].sort().reverse();
}

/** The month list of Měsíce, newest first. */
export function listMonths(doc: Doc): MonthSummary[] {
  return listedMonths(doc).map((month) => ({
    month,
    kwh: monthKwh(doc, month),
    total: monthTotal(doc, month),
    status: monthStatus(doc, month),
  }));
}

/**
 * Outstanding in whole CZK: Σ over all months of (Month total − paid). An
 * overpaid month lowers it; it is negative when overpaid overall.
 */
export function outstanding(doc: Doc): number {
  return listedMonths(doc).reduce((sum, month) => sum + monthDifference(doc, month), 0);
}
