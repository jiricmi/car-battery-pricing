// A Public Session's optional details (docs/spec.md §3, §4): where it was
// charged. Shared by logging on Zápis and the Session editor, so a new
// detail is added here once: its typed field in `PublicDetailsDraft`, its
// empty value, how a stored Session fills it, and how it is checked.
import type { PublicDetails, PublicSession } from "./doc.ts";
import { canonicalOperator } from "./operators.ts";

/** The Public Session details as typed. */
export type PublicDetailsDraft = {
  /** Místo, free text. */
  place: string;
  /** Provozovatel: the picked name, or the "＋ Jiný…" text when `operatorOther`. */
  operator: string;
  /** "＋ Jiný…" is picked: `operator` is free text. */
  operatorOther: boolean;
};

/** Nothing filled in: a new Zápis form, or a Home Session switched to Public. */
export function emptyPublicDetails(): PublicDetailsDraft {
  return { place: "", operator: "", operatorOther: false };
}

/** A stored Public Session's details as typed, for the Session editor. */
export function publicDetailsDraft(session: PublicSession): PublicDetailsDraft {
  return { place: session.place, operator: session.operator, operatorOther: false };
}

export type PublicDetailsCheck = { ok: true; details: PublicDetails } | { ok: false; error: string };

/**
 * The details as stored: texts trimmed ("" when empty), a "Jiný…" Operator
 * equal to a built-in one saved as its built-in name. Missing details
 * (`undefined`) are not filled in.
 */
export function checkPublicDetails(typed: Partial<PublicDetailsDraft> = {}): PublicDetailsCheck {
  const draft = { ...emptyPublicDetails(), ...typed };
  const operator = draft.operatorOther ? canonicalOperator(draft.operator) : draft.operator.trim();
  return { ok: true, details: { place: draft.place.trim(), operator, power: null } };
}
