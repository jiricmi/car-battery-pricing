// The Operator of a Public Session (docs/spec.md §3, §4): the built-in list
// of charging networks, how a typed "Jiný…" name is saved, and the picker's
// groups ordered by the user's use.
import type { Doc, PublicSession } from "./doc.ts";
import { matchingKey } from "./matching.ts";

/** A built-in Operator: its short name, and for Zahraničí its countries. */
export type BuiltInOperator = { name: string; countries?: string };

/** Česko, in the fixed order (CZ network size). */
export const CZECH_OPERATORS: readonly BuiltInOperator[] = [
  "ČEZ",
  "PRE",
  "E.ON",
  "innogy",
  "Tesla",
  "Teplárny Brno",
  "Lidl",
  "Shell",
  "Ionity",
  "MOL",
  "ORLEN",
  "Chargee",
].map((name) => ({ name }));

/** Zahraničí, in the fixed order, with the countries shown in the picker. */
export const ABROAD_OPERATORS: readonly BuiltInOperator[] = [
  { name: "GreenWay", countries: "SK, PL" },
  { name: "OMV", countries: "AT" },
  { name: "EnBW", countries: "DE" },
];

const BUILT_IN = [...CZECH_OPERATORS, ...ABROAD_OPERATORS];

/** Matching, and on top of it ignoring all whitespace and punctuation: "e.on" ~ "E.ON". */
function looseKey(name: string): string {
  return matchingKey(name).replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * The Operator to save for a "Jiný…" text: a built-in name when the text
 * equals one ignoring case, diacritics, whitespace and punctuation
 * ("cez" → "ČEZ", "e.on" → "E.ON"), otherwise the text trimmed.
 */
export function canonicalOperator(typed: string): string {
  const trimmed = typed.trim();
  const key = looseKey(trimmed);
  if (key === "") return trimmed;
  return BUILT_IN.find((operator) => looseKey(operator.name) === key)?.name ?? trimmed;
}

/** One Operator chip of the picker: the name to store and the label shown. */
export type OperatorOption = { name: string; label: string };

/**
 * The picker's groups, never mixed. Within each: used Operators first, by
 * the number of Public Sessions with them (ties: the most recent Session
 * first, by date then `created`), then the unused ones in the fixed order.
 */
export type OperatorGroups = {
  /** The built-in Česko Operators. */
  czech: OperatorOption[];
  /**
   * Vlastní: the Sessions' Operators that aren't a built-in name, merged by
   * Matching and shown with the latest spelling; used ones only.
   */
  custom: OperatorOption[];
  /** The built-in Zahraničí Operators, labelled with their countries. */
  abroad: OperatorOption[];
};

type Usage = {
  count: number;
  /** Position of the most recent Session with it; higher = more recent. */
  recency: number;
  /** The spelling of that most recent Session. */
  latest: string;
};

/** The Operator picker's groups, ordered by use in all of the document's Public Sessions. */
export function operatorGroups(doc: Doc): OperatorGroups {
  const usage = operatorUsage(doc);
  const builtIn = (operators: readonly BuiltInOperator[]): OperatorOption[] =>
    byUse(
      operators.map((operator) => ({
        option: { name: operator.name, label: operator.countries ? `${operator.name} (${operator.countries})` : operator.name },
        usage: usage.get(matchingKey(operator.name)),
      })),
    );
  const builtInKeys = new Set(BUILT_IN.map((operator) => matchingKey(operator.name)));
  const custom = [...usage]
    .filter(([key]) => !builtInKeys.has(key))
    .map(([, used]) => ({ option: { name: used.latest, label: used.latest }, usage: used }));
  return { czech: builtIn(CZECH_OPERATORS), custom: byUse(custom), abroad: builtIn(ABROAD_OPERATORS) };
}

/** Public Sessions with an Operator, counted per Matching key. */
function operatorUsage(doc: Doc): Map<string, Usage> {
  const usage = new Map<string, Usage>();
  const publicSessions = doc.sessions.filter((session): session is PublicSession => session.kind === "public");
  oldestFirst(publicSessions).forEach((session, recency) => {
    if (session.operator === "") return;
    const key = matchingKey(session.operator);
    usage.set(key, { count: (usage.get(key)?.count ?? 0) + 1, recency, latest: session.operator });
  });
  return usage;
}

/** Sorted by date, then by `created`, as in the month detail. */
function oldestFirst<T extends { date: string; created: string }>(sessions: T[]): T[] {
  return [...sessions].sort((a, b) => compare(a.date, b.date) || compare(a.created, b.created));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Used first (most used, then most recent), then the unused in the given order (the sort is stable). */
function byUse(entries: { option: OperatorOption; usage: Usage | undefined }[]): OperatorOption[] {
  const count = (usage: Usage | undefined): number => usage?.count ?? 0;
  const recency = (usage: Usage | undefined): number => usage?.recency ?? -1;
  return [...entries]
    .sort((a, b) => count(b.usage) - count(a.usage) || recency(b.usage) - recency(a.usage))
    .map((entry) => entry.option);
}
