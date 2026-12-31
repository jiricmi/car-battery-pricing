// The kind and mode part of a Session form as typed, shared by the Zápis
// draft and the Session editor's draft: the inputs of both kinds and every
// mode are kept, so switching back and forth doesn't lose them.
import type { SessionKind, SessionMode } from "./doc.ts";
import type { CurrentKind } from "./estimate.ts";
import type { PublicDetailsDraft } from "./public-details.ts";
import type { HomeInputs, PublicInputs, SessionInputs } from "./session-calc.ts";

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
  /** Public: the optional details (Místo, …), as typed. */
  details: PublicDetailsDraft;
  /** Public: Prostoj (Kč), as typed. */
  idle?: string;
  /** Public: the Price band the user tapped; empty = the preselected one. */
  band?: string | null;
  /** Public: AC or DC as the Receipt says, deciding between bands that share a kW range. */
  current?: CurrentKind | null;
  /** Public, an Estimate in the Session editor: "Odhad sedí" is on. */
  confirmed?: boolean;
};

/** The active kind's (and for Home the active mode's) fields, as the commands take them. */
export function draftInputs(draft: SessionModeDraft): SessionInputs {
  return draft.kind === "public" ? publicDraftInputs(draft) : homeDraftInputs(draft);
}

/** The Public fields, as `calculatePublic` takes them. */
export function publicDraftInputs(draft: SessionModeDraft): PublicInputs {
  const { publicKwh, amount, details, idle, band, current, confirmed } = draft;
  return { kind: "public", kwh: publicKwh, amount, details, idle, band, current, confirmed };
}

/** A change of the form as it takes effect: a tapped Price band wins over an entered amount. */
export function withoutBeatenAmount<Change extends Partial<SessionModeDraft>>(change: Change): Change {
  return change.band ? { ...change, amount: "" } : change;
}

/** The form after a change: a tapped Price band stays only until the Operator, Rated power or date changes. */
export function withoutStaleBand<Draft extends SessionModeDraft & { date: string }>(before: Draft, after: Draft): Draft {
  const same =
    before.date === after.date &&
    before.details.operator === after.details.operator &&
    before.details.power === after.details.power;
  return same || !after.band ? after : { ...after, band: undefined };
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

/**
 * True while none of the active kind's (mode's) required fields has been
 * filled in; the optional Public details don't count.
 */
export function isUntouched(draft: SessionModeDraft): boolean {
  const { mode: _mode, ...homeFields } = homeDraftInputs(draft);
  const required: string[] = draft.kind === "public" ? [draft.publicKwh, draft.amount] : Object.values(homeFields);
  return required.every((value) => value.trim() === "");
}
