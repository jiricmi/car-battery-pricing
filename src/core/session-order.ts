// The time order of Sessions: by date, then by `created`, as in the month
// detail. Used wherever "the most recent Session" decides something.

/** Sorted by date, then by `created`, oldest first. */
export function oldestFirst<T extends { date: string; created: string }>(sessions: readonly T[]): T[] {
  // "YYYY-MM-DD" dates and UTC ISO timestamps both compare in time order as strings.
  return [...sessions].sort((a, b) => compare(a.date, b.date) || compare(a.created, b.created));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
