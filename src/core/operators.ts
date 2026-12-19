// The Operator of a Public Session (docs/spec.md §3, §4): the built-in list
// of charging networks and how a typed "Jiný…" name is saved.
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
