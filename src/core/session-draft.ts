// The mode part of a Session form as typed, shared by the Zápis draft and
// the Session editor's draft: the inputs of every mode are kept, so
// switching modes back and forth doesn't lose them.
import type { SessionMode } from "./doc.ts";
import type { SessionInputs } from "./session-calc.ts";

export type SessionModeDraft = {
  mode: SessionMode;
  /** The inputs of all modes as typed; only the active mode's are used. */
  p1: string;
  p2: string;
  kwh: string;
  start: string;
  end: string;
};

/** The active mode's fields, as `calculateSession` takes them. */
export function draftInputs(draft: SessionModeDraft): SessionInputs {
  switch (draft.mode) {
    case "pct":
      return { mode: "pct", p1: draft.p1, p2: draft.p2 };
    case "kwh":
      return { mode: "kwh", kwh: draft.kwh };
    case "meter":
      return { mode: "meter", start: draft.start, end: draft.end };
  }
}

/** True while none of the active mode's fields has been filled in. */
export function isUntouched(draft: SessionModeDraft): boolean {
  return Object.entries(draftInputs(draft)).every(([key, value]) => key === "mode" || value.trim() === "");
}
