// Matching (docs/spec.md §4): the one normalisation used wherever values
// from history are compared, e.g. two Places or two custom Operators. Two
// values are the same when equal ignoring case, diacritics and extra
// whitespace (leading, trailing, repeated). No fuzzy matching.

/**
 * The Matching key of a text: lower case, without diacritics, trimmed and
 * with whitespace runs collapsed to one space. Equal keys = the same value;
 * a key containing another's = a search hit.
 * "Humpolec,  Shell u D1 " → "humpolec, shell u d1".
 */
export function matchingKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** True when the two texts are the same by Matching. */
export function sameByMatching(a: string, b: string): boolean {
  return matchingKey(a) === matchingKey(b);
}
