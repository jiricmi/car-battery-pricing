// Calendar dates as stored in the document: "YYYY-MM-DD" days and
// "YYYY-MM" months. "Today" is the local calendar day of the injected now.

/** "YYYY-MM-DD" of `now` in local time. */
export function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** "HHmmss" of `now` in local time, e.g. for file names. */
export function localTime(now: Date): string {
  return `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

/** At least 2 digits: 5 → "05". */
export function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** The day `days` after a "YYYY-MM-DD" date, before it when negative. */
export function shiftDay(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** The "YYYY-MM" month a "YYYY-MM-DD" date belongs to. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** The current "YYYY-MM" month in local time. */
export function currentMonth(now: Date): string {
  return monthOf(localDate(now));
}

/**
 * Checks a Session's date field: a real "YYYY-MM-DD" day,
 * not after today. Returns a Czech error, or `null` when the date is fine.
 */
export function pastDateError(date: string, now: Date): string | null {
  if (date.trim() === "") return "Zadejte datum.";
  if (!isCalendarDate(date)) return "Zadejte platné datum.";
  // "YYYY-MM-DD" strings compare in calendar order.
  if (date > localDate(now)) return "Datum nemůže být v budoucnosti.";
  return null;
}

/** A real day written as "YYYY-MM-DD". */
export function isCalendarDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}
