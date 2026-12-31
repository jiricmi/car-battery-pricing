// The Duration on a Receipt (docs/spec.md §4): the value labelled Doba or
// Trvání, else the end minus the start of charging. Labels may have only
// words known to mean the whole Session, so "Průměrná doba" or "Doba zdarma"
// is never taken for it.
import { hasKeyword, wordsOf } from "./keywords.ts";
import { labelOf, meaningOf, type Cell } from "./layout.ts";
import type { Found } from "./read-receipt.ts";
import { datesIn, withoutDates } from "./receipt-dates.ts";

const DURATION = ["doba", "trvani", "duration"];
const START = ["start", "zahajen", "zacat"];
const END = ["end", "konec", "ukoncen", "dokoncen"];
const SESSION = ["nabijeni", "dobijeni", "relace", "charging", "session"];
const DURATION_LABEL = [...DURATION, ...SESSION, "celk", "total", "hod", "h", "hh", "mm", "ss"];
const TIME_LABEL = [...START, ...END, ...SESSION, "datum", "cas", "a", "date", "time", "of"];
const AVERAGE_SIGN = /[ø⌀∅]/;

/** "02:36:10"; "38:12" may be hours or minutes, so it isn't read. */
const CLOCK_DURATION = /^(\d{1,2}):([0-5]\d):([0-5]\d)(?![\d:.,])/;
/** "50 min", "1 h 02 m", "2 hod 36 min 10 s" */
const UNIT_DURATION =
  /^(?=\d)(?:(\d{1,2})\s*(?:h|hod|hodin[ay]?)(?![a-z])\.?\s*)?(?:(\d{1,4})\s*(?:m|min|minut[ay]?)(?![a-z])\.?\s*)?(?:(\d{1,2})\s*(?:s|sec|sek|sekund[ay]?)(?![a-z])\.?)?/;
/** After a value: there's more of it, or it isn't what was charged for. */
const CONTINUED = /\d:\d|(?<!\/\s*)\b[\dl|]*\s?(h|hod|min|m|s|sec|sek)\b|zdarma|free|navic/;
const TIME_LIKE = /\d:\d|\d\s*(h|hod|hodin[ay]?|m|min|minut[ay]?)(?![a-z])/;
/** "21:10", "21:10:30", not "09:10 PM". */
const CLOCK = /(?<![\d:.,])([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?![\d:]|\s*[ap]\.?\s?m\b)/g;

/** Longer than this a digit was most likely misread. */
const MAX_SECONDS = 24 * 3600;
/** The start and end may be shown without seconds. */
const TOLERANCE_SECONDS = 60;

/** The Duration in whole seconds. */
export function findDuration(cells: Cell[]): Found<number> {
  const labelled = new Set(cells.filter(isDurationLabel).flatMap(valuesOf).map(parseDuration));
  if (labelled.has(null)) return { value: null, reason: "unreadable" };
  if (labelled.size > 1) return { value: null, reason: "unclear" };
  const [value] = labelled;
  const elapsed = startToEnd(cells);
  if (value === undefined || value === null) return elapsed;
  if (elapsed.value === null) return elapsed.reason === "missing" ? { value } : elapsed;
  return Math.abs(elapsed.value - value) > TOLERANCE_SECONDS ? { value: null, reason: "unclear" } : { value };
}

/** OCR reads 0 as O: "O2:36:1O", "5O min". */
function withZeros(plain: string): string {
  return plain.replace(/(?<![a-z0-9])(?=[o:]*\d)[\do:]+(?![a-z0-9])/g, (digits) => digits.replace(/o/g, "0"));
}

/** The text before the first digit, and the rest. */
function splitAtDigit(plain: string): { label: string; rest: string } {
  const text = withZeros(plain);
  const at = text.search(/\d/);
  return at < 0 ? { label: text, rest: "" } : { label: text.slice(0, at), rest: text.slice(at) };
}

function isDurationLabel({ plain }: Cell): boolean {
  const { label } = splitAtDigit(plain);
  return hasKeyword(label, DURATION) && !AVERAGE_SIGN.test(label) && hasOnly(label, DURATION_LABEL);
}

function hasOnly(plain: string, keywords: readonly string[]): boolean {
  return wordsOf(plain).every((word) => hasKeyword(word, keywords));
}

/** The texts that may be the label's value: in its own line, to the right, or right below or above. */
function valuesOf(label: Cell): string[] {
  const right = label.row.slice(label.row.indexOf(label) + 1);
  const next = right.findIndex((cell) => !/\d/.test(cell.plain));
  const values = right.slice(0, next < 0 ? undefined : next).map(({ plain }) => plain);
  const own = splitAtDigit(label.plain).rest;
  if (own !== "" || values.length > 0) return [[own, ...values].join(" ").trim()];
  const nearby = label.page.filter((cell) => labelOf(cell) === label || isRightAbove(cell, label));
  return [...new Set(nearby.map(joinedWithClose))].filter((text) => TIME_LIKE.test(withZeros(text)));
}

/** A value above its label, as FordPass has it, unless it has a label of its own. */
function isRightAbove(cell: Cell, label: Cell): boolean {
  const gap = label.top - cell.bottom;
  const overlaps = cell.left < label.right && label.left < cell.right;
  return overlaps && gap >= -0.3 * label.height && gap < label.height && labelOf(cell) === undefined;
}

/** "1 hod" and "15 min" next to each other are one value. */
function joinedWithClose(cell: Cell): string {
  const { row } = cell;
  const isClose = (index: number): boolean => {
    const [left, right] = [row[index], row[index + 1]];
    return !!left && !!right && /\d/.test(left.plain) && /\d/.test(right.plain) && right.left - left.right < left.height;
  };
  let first = row.indexOf(cell);
  let last = first;
  while (isClose(first - 1)) first -= 1;
  while (isClose(last)) last += 1;
  return row
    .slice(first, last + 1)
    .map(({ plain }) => plain)
    .join(" ");
}

/** In seconds; `null` when it can't be trusted. */
function parseDuration(value: string): number | null {
  const text = withZeros(value);
  const clock = CLOCK_DURATION.exec(text);
  const match = clock ?? UNIT_DURATION.exec(text);
  if (!match) return null;
  const [all, h, m, s] = match;
  const rest = text.slice(all.length);
  if (CONTINUED.test(rest) || (!clock && /\d/.test(rest))) return null;
  const [hours, minutes, seconds] = [Number(h ?? 0), Number(m ?? 0), Number(s ?? 0)];
  if (seconds > 59 || (h !== undefined && minutes > 59)) return null;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 && total <= MAX_SECONDS ? total : null;
}

/** `missing` when a date or time isn't there, another reason when they contradict each other. */
function startToEnd(cells: Cell[]): Found<number> {
  const starts = momentsOf(cells, START, END);
  const ends = momentsOf(cells, END, START);
  const [start] = starts;
  const [end] = ends;
  if (starts.size > 1 || ends.size > 1) return { value: null, reason: "unclear" };
  if (start === undefined || end === undefined) return { value: null, reason: "missing" };
  if (end <= start) return { value: null, reason: "unclear" };
  const seconds = (end - start) / 1000;
  return seconds <= MAX_SECONDS ? { value: seconds } : { value: null, reason: "unreadable" };
}

/** The moments with both a date and time labelled by one of the keywords and none of the `other` ones. */
function momentsOf(cells: Cell[], keywords: readonly string[], other: readonly string[]): Set<number> {
  return new Set(
    cells.flatMap((cell) => {
      const meaning = withZeros(meaningOf(cell));
      const [date, ...moreDates] = new Set(datesIn(meaning));
      if (date === undefined || moreDates.length > 0) return [];
      const text = withoutDates(meaning);
      const { label } = splitAtDigit(text);
      if (!hasKeyword(label, keywords) || hasKeyword(text, other) || !hasOnly(label, TIME_LABEL)) return [];
      const [clock, ...moreClocks] = clocksIn(/\d/.test(text) ? text : timeAfter(cell));
      if (clock === undefined || moreClocks.length > 0) return [];
      // Local time, so a night when the clocks change counts right.
      return [new Date(`${date}T${clock}`).getTime()];
    }),
  );
}

/** The time in the next column. */
function timeAfter(cell: Cell): string {
  const next = withZeros(cell.row[cell.row.indexOf(cell) + 1]?.plain ?? "");
  return /^[\d:]+$/.test(next) ? next : "";
}

/** "HH:MM:SS" */
function clocksIn(text: string): string[] {
  return [...text.matchAll(CLOCK)].map(([, h = "", m = "", s = "00"]) => `${h.padStart(2, "0")}:${m}:${s}`);
}
