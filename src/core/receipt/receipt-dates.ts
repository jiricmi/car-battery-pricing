// Dates as written on Receipts (docs/spec.md §4), read from plain text
// (lower case, no diacritics).
import { isCalendarDate } from "../dates.ts";
import { sameButOneLetter } from "./keywords.ts";

/** Czech (both forms used in dates) and English month names, January first. */
const MONTHS: readonly (readonly string[])[] = [
  ["ledna", "leden", "january", "jan"],
  ["unora", "unor", "february", "feb"],
  ["brezna", "brezen", "march", "mar"],
  ["dubna", "duben", "april", "apr"],
  ["kvetna", "kveten", "may"],
  ["cervna", "cerven", "june", "jun"],
  ["cervence", "cervenec", "july", "jul"],
  ["srpna", "srpen", "august", "aug"],
  ["zari", "september", "sept", "sep"],
  ["rijna", "rijen", "october", "oct"],
  ["listopadu", "listopad", "november", "nov"],
  ["prosince", "prosinec", "december", "dec"],
];

const WEEKDAYS = /\b(pondeli|utery|streda|ctvrtek|patek|sobota|nedele|(mon|tues|wednes|thurs|fri|satur|sun)day)\b/g;

/** 1–12, or `null` when the word is no month or could be two. */
function monthNumber(word: string): number | null {
  const having = (matches: (name: string) => boolean): number[] =>
    MONTHS.flatMap((names, index) => (names.some(matches) ? [index + 1] : []));
  const exact = having((name) => name === word);
  const found = exact.length > 0 ? exact : having((name) => sameButOneLetter(word, name));
  return found.length === 1 ? (found[0] ?? null) : null;
}

type DateParts = { year: string | undefined; month: string | undefined; day: string | undefined };

const FORMATS: readonly { pattern: RegExp; parts: (groups: string[]) => DateParts }[] = [
  // 21.12.2026, 21. 12. 26; not the start of a time ("21.12. 11:45")
  {
    pattern: /(?<![\d.])(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}|\d{2})(?![\d:])/g,
    parts: ([day, month, year]) => ({ year, month, day }),
  },
  // 2026-12-21, 2026/12/21
  { pattern: /(?<!\d)(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?!\d)/g, parts: ([year, , month, day]) => ({ year, month, day }) },
  // 21/12/2026
  { pattern: /(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/g, parts: ([day, month, year]) => ({ year, month, day }) },
  // 21. prosince 2026, 21 Dec 2026
  { pattern: /(?<!\d)(\d{1,2})\.?\s+([a-z][a-z0-9]{2,})\.?,?\s+(\d{4})(?!\d)/g, parts: ([day, month, year]) => ({ year, month, day }) },
  // prosince 21, 2026, Dec 21, 2026
  { pattern: /(?<![a-z0-9])([a-z][a-z0-9]{2,})\.?\s+(\d{1,2}),?\s+(\d{4})(?!\d)/g, parts: ([month, day, year]) => ({ year, month, day }) },
];

/** The real calendar days in a plain text, as "YYYY-MM-DD". */
export function datesIn(plain: string): string[] {
  return FORMATS.flatMap(({ pattern, parts }) =>
    [...plain.matchAll(pattern)].flatMap(([, ...groups]) => {
      const { year = "", month = "", day = "" } = parts(groups);
      const number = /^\d/.test(month) ? Number(month) : monthNumber(month);
      if (number === null) return [];
      const date = `${year.padStart(4, "20")}-${String(number).padStart(2, "0")}-${day.padStart(2, "0")}`;
      return isCalendarDate(date) ? [date] : [];
    }),
  );
}

/** The plain text without its dates and weekdays. */
export function withoutDates(plain: string): string {
  return FORMATS.reduce((rest, { pattern }) => rest.replace(pattern, (date) => (datesIn(date).length > 0 ? "" : date)), plain).replace(
    WEEKDAYS,
    "",
  );
}

/** Whole days from one date to a later one. */
export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000;
}
