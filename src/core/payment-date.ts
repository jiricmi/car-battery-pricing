import { sessionDateError } from "./months.ts";

/**
 * Checks a Payment's date field: a real "YYYY-MM-DD" day, not after today
 * (the same rule as a Session's date). Returns a Czech error or `null`.
 */
export function paymentDateError(date: string, now: Date): string | null {
  return sessionDateError(date, now);
}
