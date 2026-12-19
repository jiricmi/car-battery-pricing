// What is typed into the Zápis form. Kept outside the DOM so it survives
// re-renders and tab switches (e.g. a trip to Nastavení to set the price).
import { localDate, type LogDraft, type SessionMode } from "../../core/index.ts";

export type ZapisDraft = LogDraft;

let draft: ZapisDraft | null = null;

/** The current draft, started on Procenta baterie and today. */
export function currentDraft(now: Date): ZapisDraft {
  draft ??= emptyDraft("pct", now);
  return draft;
}

/** After logging: clear the inputs, date back to today, keep the mode. */
export function clearDraft(now: Date): void {
  if (draft) draft = emptyDraft(draft.mode, now);
}

function emptyDraft(mode: SessionMode, now: Date): ZapisDraft {
  return { mode, date: localDate(now), note: "", p1: "", p2: "", kwh: "", start: "", end: "" };
}
