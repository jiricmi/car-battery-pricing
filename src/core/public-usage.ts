// How often and how recently the Public Sessions use a text detail (a
// Place, an Operator), compared by Matching. Shared by the Place
// suggestions and the Operator picker, which both order by use.
import type { Doc, PublicSession } from "./doc.ts";
import { matchingKey } from "./matching.ts";
import { oldestFirst } from "./session-order.ts";

/** The Public Sessions with one text, by Matching. */
export type Usage = {
  count: number;
  /** Position of its most recent Session (date, then `created`); higher = more recent. */
  recency: number;
  /** Its most recent Session, e.g. for its spelling. */
  latest: PublicSession;
};

/** The Public Sessions with a non-empty `text`, grouped by its Matching key. */
export function usageByMatching(doc: Doc, text: (session: PublicSession) => string): Map<string, Usage> {
  const usage = new Map<string, Usage>();
  const publicSessions = doc.sessions.filter((session): session is PublicSession => session.kind === "public");
  oldestFirst(publicSessions).forEach((session, recency) => {
    if (text(session) === "") return;
    const key = matchingKey(text(session));
    usage.set(key, { count: (usage.get(key)?.count ?? 0) + 1, recency, latest: session });
  });
  return usage;
}

/**
 * Used first: the most used, ties the most recent first; then the unused
 * (`undefined` usage) in the given order.
 */
export function byUse<T>(entries: readonly T[], usageOf: (entry: T) => Usage | undefined): T[] {
  const count = (entry: T): number => usageOf(entry)?.count ?? 0;
  const recency = (entry: T): number => usageOf(entry)?.recency ?? -1;
  // The sort is stable, so the unused keep their order.
  return [...entries].sort((a, b) => count(b) - count(a) || recency(b) - recency(a));
}
