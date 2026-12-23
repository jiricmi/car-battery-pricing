// Places from history (docs/spec.md §4): the suggestions under Místo, and
// the Operator and Rated power a tapped Place prefills. Derived from the
// Sessions only; Places are compared by Matching, never rewritten.
import type { Doc } from "./doc.ts";
import { matchingKey } from "./matching.ts";
import { publicDetailsDraft, type PublicDetailsDraft } from "./public-details.ts";
import { byUse, usageByMatching, type Usage } from "./public-usage.ts";

/** How many Place chips show under Místo. */
const SHOWN_PLACES = 3;

/**
 * The Place suggestions: distinct Places, most used first (ties: the most
 * recent Session first), each with the spelling of its most recent Session;
 * at most 3. While typing, only the Places whose Matching key contains the
 * typed text's ("shell" finds "Humpolec, Shell u D1"; no fuzzy matching).
 */
export function placeSuggestions(doc: Doc, typed: string): string[] {
  const search = matchingKey(typed);
  const matching = [...knownPlaces(doc)].filter(([key]) => key.includes(search)).map(([, known]) => known);
  return byUse(matching, (known) => known)
    .slice(0, SHOWN_PLACES)
    .map((known) => known.latest.place);
}

/**
 * The details after tapping a Place chip: the Place filled in, and the
 * Operator and Rated power of the most recent Public Session with that
 * Place (date, then `created`) prefilled where still empty. Anything already
 * filled in stays; a picked `jiný` / "＋ Jiný…" with an empty field counts
 * as empty.
 */
export function prefillFromPlace(doc: Doc, place: string, details: PublicDetailsDraft): PublicDetailsDraft {
  const prefilled = { ...details, place };
  const latest = knownPlaces(doc).get(matchingKey(place))?.latest;
  if (latest === undefined) return prefilled;
  const stored = publicDetailsDraft(latest);
  if (details.operator.trim() === "" && stored.operator !== "") {
    prefilled.operator = stored.operator;
    prefilled.operatorOther = stored.operatorOther;
  }
  if (details.power.trim() === "" && stored.power !== "") {
    prefilled.power = stored.power;
    prefilled.powerOther = stored.powerOther;
  }
  return prefilled;
}

/** The spelling of an earlier Place equal by Matching, or `null`. */
export function earlierPlace(doc: Doc, place: string): string | null {
  return knownPlaces(doc).get(matchingKey(place))?.latest.place ?? null;
}

/** The distinct Places of the Public Sessions, by Matching key; `latest` gives the spelling, Operator and Rated power. */
function knownPlaces(doc: Doc): Map<string, Usage> {
  return usageByMatching(doc, (session) => session.place);
}
