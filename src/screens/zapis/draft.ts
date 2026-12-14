// What is typed into the Zápis form. Kept outside the DOM so it survives
// re-renders and tab switches (e.g. a trip to Nastavení to set the price).
import { defaultCarId, localDate, type Doc, type LogDraft, type SessionMode } from "../../core/index.ts";

export type ZapisDraft = LogDraft;

let draft: ZapisDraft | null = null;

/** The current draft, started (or repaired if its Car is gone) for `doc`. */
export function currentDraft(doc: Doc, now: Date): ZapisDraft {
  if (!draft) draft = emptyDraft("pct", defaultCarId(doc), now);
  if (!doc.cars.some((car) => car.id === draft?.carId)) draft.carId = defaultCarId(doc);
  return draft;
}

/** Preselects a Car, e.g. one just added from the Car selector. */
export function selectDraftCar(carId: string): void {
  if (draft) draft.carId = carId;
}

/** After logging: clear the inputs, date back to today, keep mode and Car. */
export function clearDraft(now: Date): void {
  if (draft) draft = emptyDraft(draft.mode, draft.carId, now);
}

function emptyDraft(mode: SessionMode, carId: string, now: Date): ZapisDraft {
  return { mode, date: localDate(now), carId, note: "", p1: "", p2: "", kwh: "", start: "", end: "" };
}
