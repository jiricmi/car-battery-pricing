// The kind and mode part of a Session form as typed, shared by the Zápis
// draft and the Session editor's draft: the inputs of both kinds and every
// mode are kept, so switching back and forth doesn't lose them.
import type { SessionKind, SessionMode } from "./doc.ts";
import type { HomeInputs, SessionInputs } from "./session-calc.ts";

export type SessionModeDraft = {
  kind: SessionKind;
  /** Home: the active mode. */
  mode: SessionMode;
  /** The inputs of all Home modes as typed; only the active mode's are used. */
  p1: string;
  p2: string;
  kwh: string;
  start: string;
  end: string;
  /** Public: kWh charged and amount paid, as typed. Never prefilled from Home's `kwh`. */
  publicKwh: string;
  amount: string;
};

/** The active kind's (and for Home the active mode's) fields, as the commands take them. */
export function draftInputs(draft: SessionModeDraft): SessionInputs {
  if (draft.kind === "public") return { kind: "public", kwh: draft.publicKwh, amount: draft.amount };
  return homeDraftInputs(draft);
}

/** The active Home mode's fields, as `calculateSession` takes them. */
export function homeDraftInputs(draft: SessionModeDraft): HomeInputs {
  switch (draft.mode) {
    case "pct":
      return { mode: "pct", p1: draft.p1, p2: draft.p2 };
    case "kwh":
      return { mode: "kwh", kwh: draft.kwh };
    case "meter":
      return { mode: "meter", start: draft.start, end: draft.end };
  }
}

/** True while none of the active kind's (mode's) fields has been filled in. */
export function isUntouched(draft: SessionModeDraft): boolean {
  return Object.entries(draftInputs(draft)).every(([key, value]) => key === "mode" || key === "kind" || value.trim() === "");
}
