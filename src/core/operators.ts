// The Operator of a Public Session (docs/spec.md §3, §4): the built-in list
// of charging networks, how a typed "Jiný…" name is saved, and the picker's
// groups ordered by the user's use.
import type { Doc } from "./doc.ts";
import { matchingKey } from "./matching.ts";
import { byUse, usageByMatching } from "./public-usage.ts";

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

/**
 * The country and operator ID an EVSE ID starts with ("CZ*PRE*E…"), for the
 * built-in Operators; none is known for OMV. Collected by hand from the
 * public register of the ŘSD (https://idro.rsd.cz) and, for the IDs from
 * abroad, the Slovak, Polish and German registers.
 */
export const EVSE_OPERATOR_IDS: readonly { id: string; operator: string }[] = Object.entries({
  "ČEZ": ["CZ CEZ"],
  "PRE": ["CZ PRE"],
  "E.ON": ["CZ UFC", "CZ EON", "DE UFC"],
  "innogy": ["CZ INN"],
  "Tesla": ["CZ TSL", "PL TSL"],
  "Teplárny Brno": ["CZ TBR"],
  "Lidl": ["CZ LDL"],
  "Shell": ["CZ TNM", "SK TNM", "DE TNM"],
  "Ionity": ["CZ IOY", "SK IOY", "PL IOY", "DE IOY", "DE ION"],
  "MOL": ["CZ MOL"],
  "ORLEN": ["CZ ORL"],
  "Chargee": ["CZ 777"],
  "GreenWay": ["SK GWP", "SK GWN", "PL GWP", "PL GWN", "PL 7R5", "CZ GWP"],
  "EnBW": ["DE EBW"],
}).flatMap(([operator, ids]) => ids.map((id) => ({ id, operator })));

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

/** A built-in name at the very start of a text, whole words, and what follows it. */
export function builtInOperatorAtStart(text: string): { name: string; rest: string } | null {
  const key = matchingKey(text);
  for (const { name } of BUILT_IN) {
    // "E.ON", "EON" and "E ON" are the same name. "Pre-authorization" is just a word.
    const end = name === "PRE" ? "(?![a-z0-9]|-[a-z])" : "(?![a-z0-9])";
    const spelled = new RegExp(`^${[...looseKey(name)].join("[\\s.·-]?")}${end}`).exec(key);
    if (spelled) return { name, rest: key.slice(spelled[0].length) };
  }
  return null;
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

/** The Operator picker's groups, ordered by use in all of the document's Public Sessions. */
export function operatorGroups(doc: Doc): OperatorGroups {
  const usage = usageByMatching(doc, (session) => session.operator);
  const builtIn = (operators: readonly BuiltInOperator[]): OperatorOption[] =>
    byUse(operators, (operator) => usage.get(matchingKey(operator.name))).map((operator) => ({
      name: operator.name,
      label: operator.countries ? `${operator.name} (${operator.countries})` : operator.name,
    }));
  const builtInKeys = new Set(BUILT_IN.map((operator) => matchingKey(operator.name)));
  const custom = byUse(
    [...usage].filter(([key]) => !builtInKeys.has(key)).map(([, used]) => used),
    (used) => used,
  ).map((used) => ({ name: used.latest.operator, label: used.latest.operator }));
  return { czech: builtIn(CZECH_OPERATORS), custom, abroad: builtIn(ABROAD_OPERATORS) };
}
