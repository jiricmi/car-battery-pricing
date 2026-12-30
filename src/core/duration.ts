// The Duration of a Public Session (docs/spec.md §4): typed in minutes or
// as hours, minutes and seconds, stored in whole seconds.
import { rejected } from "./command.ts";
import { isBlank } from "./parse.ts";

/** "34" (minutes), "1:55" (h:mm) or "0:34:10" (h:mm:ss). */
const DURATION = /^(?:(?<minutes>\d+)|(?<h>\d+):(?<mm>[0-5]\d)(?::(?<ss>[0-5]\d))?)$/;

/** Doba as typed: empty (`null`), or more than 0 in one of the formats, in whole seconds. */
export function checkDuration(raw: string): { ok: true; duration: number | null } | { ok: false; error: string } {
  if (isBlank(raw)) return { ok: true, duration: null };
  const { minutes, h, mm, ss } = DURATION.exec(raw.trim())?.groups ?? {};
  const seconds = minutes === undefined ? Number(h) * 3600 + Number(mm) * 60 + Number(ss ?? 0) : Number(minutes) * 60;
  // NaN when no format matched; too many digits can't be stored exactly.
  if (!Number.isSafeInteger(seconds)) return rejected("Dobu zadejte v minutách (34) nebo jako 1:55 či 0:34:10.");
  if (seconds === 0) return rejected("Doba musí být větší než 0.");
  return { ok: true, duration: seconds };
}

/** A stored Duration as it is typed, in the shortest format: "34", "1:55", "0:34:10"; "" when not filled in. */
export function durationDraft(duration: number | null): string {
  if (duration === null) return "";
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  if (seconds === 0 && minutes < 60) return String(minutes);
  const hoursAndMinutes = `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;
  return seconds === 0 ? hoursAndMinutes : `${hoursAndMinutes}:${pad(seconds)}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
