// Places from history (docs/spec.md §4): the suggestions under Místo, and
// the Operator and Rated power a tapped Place prefills. Derived from the
// Sessions only; Places are compared by Matching, never rewritten.
import type { Doc, PublicSession } from "./doc.ts";
import { matchingKey } from "./matching.ts";
import { publicDetailsDraft, type PublicDetailsDraft } from "./public-details.ts";
import { oldestFirst } from "./session-order.ts";

/** How many Place chips show under Místo. */
const SHOWN_PLACES = 3;

/** A distinct Place of the Public Sessions. */
type KnownPlace = {
  count: number;
  /** Position of its most recent Session; higher = more recent. */
  recency: number;
  /** Its most recent Session: its spelling, Operator and Rated power. */
  latest: PublicSession;
};

/**
 * The Place suggestions: distinct Places, most used first (ties: the most
 * recent Session first), each with the spelling of its most recent Session;
 * at most 3. While typing, only the Places whose Matching key contains the
 * typed text's ("shell" finds "Humpolec, Shell u D1"; no fuzzy matching).
 */
export function placeSuggestions(doc: Doc, typed: string): string[] {
  const search = matchingKey(typed);
  return [...knownPlaces(doc)]
    .filter(([key]) => key.includes(search))
    .map(([, known]) => known)
    .sort((a, b) => b.count - a.count || b.recency - a.recency)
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

/** The Public Sessions with a Place, grouped by its Matching key. */
function knownPlaces(doc: Doc): Map<string, KnownPlace> {
  const places = new Map<string, KnownPlace>();
  const publicSessions = doc.sessions.filter((session): session is PublicSession => session.kind === "public");
  oldestFirst(publicSessions).forEach((session, recency) => {
    if (session.place === "") return;
    const key = matchingKey(session.place);
    places.set(key, { count: (places.get(key)?.count ?? 0) + 1, recency, latest: session });
  });
  return places;
}
