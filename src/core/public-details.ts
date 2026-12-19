// A Public Session's optional details (docs/spec.md §3, §4): where it was
// charged. Shared by logging on Zápis and the Session editor, so a new
// detail is added here once: its typed field in `PublicDetailsDraft`, its
// empty value, how a stored Session fills it, and how it is checked.
import type { PublicDetails, PublicSession } from "./doc.ts";

/** The Public Session details as typed. */
export type PublicDetailsDraft = {
  /** Místo, free text. */
  place: string;
};

/** Nothing filled in: a new Zápis form, or a Home Session switched to Public. */
export function emptyPublicDetails(): PublicDetailsDraft {
  return { place: "" };
}

/** A stored Public Session's details as typed, for the Session editor. */
export function publicDetailsDraft(session: PublicSession): PublicDetailsDraft {
  return { place: session.place };
}

export type PublicDetailsCheck = { ok: true; details: PublicDetails } | { ok: false; error: string };

/**
 * The details as stored: texts trimmed ("" when empty). Missing details
 * (`undefined`) are all not filled in.
 */
export function checkPublicDetails(draft: PublicDetailsDraft = emptyPublicDetails()): PublicDetailsCheck {
  return { ok: true, details: { place: draft.place.trim(), operator: "", power: null } };
}
