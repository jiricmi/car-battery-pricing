// What is typed into the Zápis form. Kept outside the DOM so it survives
// re-renders and tab switches (e.g. a trip to Nastavení to set the price).
// It lives in memory only, so a fresh app start opens on Doma + Procenta
// baterie.
import { emptyPublicDetails, localDate, type ReceiptDraft, type SessionKind, type SessionMode } from "../../core/index.ts";

/** With the notes of the last Receipt read. Replaced, never mutated. */
export type ZapisDraft = ReceiptDraft;

let draft: ZapisDraft | null = null;

/** The current draft, started on Doma, Procenta baterie and today. */
export function currentDraft(now: Date): ZapisDraft {
  draft ??= emptyDraft("home", "pct", now);
  return draft;
}

export function setDraft(next: ZapisDraft): void {
  draft = next;
}

/** After logging: clear the inputs (Public details and Receipt notes included), date back to today, keep the kind and the Home mode. */
export function clearDraft(now: Date): void {
  if (draft) draft = emptyDraft(draft.kind, draft.mode, now);
}

function emptyDraft(kind: SessionKind, mode: SessionMode, now: Date): ZapisDraft {
  return {
    kind,
    mode,
    date: localDate(now),
    startedOn: localDate(now),
    note: "",
    p1: "",
    p2: "",
    kwh: "",
    start: "",
    end: "",
    publicKwh: "",
    amount: "",
    details: emptyPublicDetails(),
    receiptNotes: {},
  };
}
