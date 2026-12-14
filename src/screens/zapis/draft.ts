// What is typed into the Zápis form. Kept outside the DOM so it survives
// re-renders and tab switches (e.g. a trip to Nastavení to set the price).
import {
  defaultCarId,
  localDate,
  type Doc,
  type LogSessionInput,
  type SessionInputs,
  type SessionMode,
} from "../../core/index.ts";

export type ZapisDraft = {
  mode: SessionMode;
  date: string;
  carId: string;
  note: string;
  p1: string;
  p2: string;
  kwh: string;
  start: string;
  end: string;
};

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

/** The active mode's fields, as the core expects them. */
export function draftInputs(d: ZapisDraft): SessionInputs {
  switch (d.mode) {
    case "pct":
      return { mode: "pct", p1: d.p1, p2: d.p2 };
    case "kwh":
      return { mode: "kwh", kwh: d.kwh };
    case "meter":
      return { mode: "meter", start: d.start, end: d.end };
  }
}

export function draftToInput(d: ZapisDraft): LogSessionInput {
  return { date: d.date, carId: d.carId, note: d.note, inputs: draftInputs(d) };
}

/** True while none of the active mode's fields has been filled in. */
export function isUntouched(d: ZapisDraft): boolean {
  return Object.entries(draftInputs(d)).every(([key, value]) => key === "mode" || value.trim() === "");
}
