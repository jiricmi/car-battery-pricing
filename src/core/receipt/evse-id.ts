// EVSE IDs on a Receipt (docs/spec.md §4): a country, an operator ID, then
// "E" and the outlet, e.g. "CZ*PRE*E123456*1". Only the prefix says
// something: the known ones give the Operator, the rest is never parsed and
// must not be read as numbers.
import { EVSE_OPERATOR_IDS } from "../operators.ts";

/** What replaces an EVSE ID in the text numbers and dates are read from. */
export const ID_MARK = "§";

const SEPARATOR = `[\\s*•·+×#\\-.'"“”]{0,2}`;
/** On folded text, so letters that look like digits are digits here. */
const EVSE_ID = new RegExp(
  `(?<![A-Z0-9])([A-Z0-9]{2})${SEPARATOR}([A-Z0-9]{3})${SEPARATOR}E[A-Z0-9]{2,}(?:[*•·+×#\\-.'"“”][A-Z0-9]+)*`,
  "g",
);

/** Upper case with the look-alikes O/0, I/1, S/5, Z/2 and B/8 made equal; the length stays. */
function fold(text: string): string {
  const digits: Record<string, string> = { O: "0", I: "1", S: "5", Z: "2", B: "8" };
  return text.replace(/[a-z]/g, (letter) => letter.toUpperCase()).replace(/[OISZB]/g, (letter) => digits[letter] ?? letter);
}

const OPERATOR_BY_ID = new Map(EVSE_OPERATOR_IDS.map(({ id, operator }) => [fold(id.replace(" ", "")), operator]));

type FoundId = { start: number; end: number; /** `null` for an ID not in the table. */ operator: string | null };

function findIds(text: string): FoundId[] {
  return [...fold(text).matchAll(EVSE_ID)].flatMap((match) => {
    const [id, country = "", operatorId = ""] = match;
    const start = match.index;
    const end = start + id.length;
    const raw = text.slice(start, end);
    // Folding makes digits of letters; a real ID starts with a letter and has digits in its outlet.
    if (!/^[a-z]/i.test(raw) || !/\d/.test(raw.slice(country.length + operatorId.length))) return [];
    return [{ start, end, operator: OPERATOR_BY_ID.get(country + operatorId) ?? null }];
  });
}

/** The text has an EVSE ID, known or not. */
export function hasEvseId(text: string): boolean {
  return findIds(text).length > 0;
}

/** The Operators of the known EVSE IDs in the text. */
export function evseOperators(text: string): string[] {
  return findIds(text).flatMap(({ operator }) => operator ?? []);
}

/** The text with every EVSE ID replaced by `ID_MARK`. */
export function withoutEvseIds(text: string): string {
  return findIds(text).reduceRight((rest, { start, end }) => rest.slice(0, start) + ID_MARK + rest.slice(end), text);
}
