// The Place on a Receipt (docs/spec.md §4): only where the text is clearly
// the station's name, otherwise nothing.
import { sameByMatching } from "../matching.ts";
import { builtInOperatorAtStart } from "../operators.ts";
import { hasEvseId } from "./evse-id.ts";
import { hasKeyword, plainText, sameButOneLetter, wordsOf } from "./keywords.ts";
import type { Cell } from "./layout.ts";
import { datesIn } from "./receipt-dates.ts";

/** The labels of a station's name, the surest first; longer ones before their own beginnings. */
const PLACE_LABELS: readonly (readonly string[])[] = [
  ["nabijeci stanice", "nazev stanice", "stanice", "charging station", "station name", "station"],
  ["misto nabijeni", "misto", "lokalita", "location"],
];

/** Lines about the charging or the app, never a station's name. */
const OTHER_LINES = [
  "detail", "podrobnost", "souhrn", "summary", "nabijeni", "charging", "session", "relace", "transakce", "historie", "prehled",
  "zpet", "hotovo", "sdilet", "stahnout", "doklad", "faktura", "konektor", "connector", "ccs", "chademo", "typ 2", "type 2",
  "zacatek", "konec", "start", "dokoncen", "ukoncen", "spusteni", "trvani", "doba", "duration", "datum", "tarif", "cena", "price",
  "celkem", "total", "castka", "energie", "energy", "vykon", "power", "baterie", "battery", "adresa", "address", "provozovatel",
  "operator", "zakaznik", "zakaznic", "vozidlo", "vehicle", "platba", "karta", "dekujeme",
];
/** What a brand's own products and companies add to its name: "E.ON Drive", "Shell Recharge", "Tesla Model Y". */
const BRAND_WORDS = new Set(
  "drive recharge futurego charge charging mobility infrastructure app plus point plugee group distribuce prodej esco supercharger model s x y 3".split(" "),
);
const COMPANY = /\b(a\.?\s?s|s\.?\s?r\.?\s?o|gmbh|spol)\b/;

/**
 * The Place by the first rule that applies: a line equal to an earlier
 * Place, the text next to a station label, a line starting with a built-in
 * Operator name, the line just above the EVSE ID. `null` when none does or
 * its lines differ. `earlier` gives an earlier Place's spelling.
 */
export function findPlace(cells: Cell[], earlier: (place: string) => string | null): string | null {
  const rules: (() => string[])[] = [
    () => cells.flatMap((cell) => [nameFrom(cell), withoutIcon(cell.raw), tidy(cell.raw)].find((name) => earlier(name) !== null) ?? []),
    ...PLACE_LABELS.map((labels) => () => cells.flatMap((cell) => labelledName(cell, labels) ?? [])),
    () => cells.filter((cell) => startsWithOperator(withoutIcon(cell.raw))).map(nameFrom),
    () => cells.filter((cell) => hasEvseId(cell.raw)).flatMap((id) => nameAbove(id) ?? []),
  ];
  for (const rule of rules) {
    const names = rule();
    if (names.length > 0) {
      const name = onlyName(names);
      return name && (earlier(name) ?? name);
    }
  }
  return null;
}

/** The one name found; a part of a longer one found too is the same name. */
function onlyName(names: string[]): string | null {
  const longest = names.reduce((a, b) => (b.length > a.length ? b : a));
  return names.every((name) => sameByMatching(name, longest) || plainText(longest).includes(plainText(name))) ? longest : null;
}

function labelledName(cell: Cell, labels: readonly string[]): string | null {
  const own = afterLabel(cell.raw, labels);
  if (own === null) return null;
  if (own !== "") return isNameLike(own) ? own : null;
  const right = cell.row.slice(cell.row.indexOf(cell) + 1);
  if (right.length > 0) {
    const name = right.find((other) => isNameLike(withoutIcon(other.raw)));
    return name ? nameFrom(name) : null;
  }
  const below = cell.page
    .filter((other) => other.top > cell.top && other.top - cell.bottom < 1.5 * cell.height && Math.abs(other.left - cell.left) < 2 * cell.height)
    .sort((a, b) => a.top - b.top)[0];
  return below && isNameLike(withoutIcon(below.raw)) ? nameFrom(below) : null;
}

/** What follows one of the labels at the start of the text: "" for the label alone, `null` without a label. */
function afterLabel(raw: string, labels: readonly string[]): string | null {
  const text = tidy(raw);
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)];
  for (const label of labels) {
    const parts = label.split(" ");
    if (!parts.every((part, index) => sameButOneLetter(plainText(words[index]?.[0] ?? ""), part))) continue;
    const last = words[parts.length - 1];
    if (last) return text.slice(last.index + last[0].length).replace(/^[\s:.\-–]+/, "");
  }
  return null;
}

function startsWithOperator(name: string): boolean {
  const operator = builtInOperatorAtStart(name);
  return operator !== null && isNameLike(name) && wordsOf(operator.rest).some((word) => !BRAND_WORDS.has(word));
}

/** The name on the line just above the EVSE ID, from its first line when it wraps. */
function nameAbove(id: Cell): string | null {
  const last = id.page
    .filter((cell) => cell.top < id.top && Math.abs(cell.left - id.left) < 3 * id.height && Math.abs(id.top - cell.bottom) < 2.5 * id.height)
    .sort((a, b) => b.top - a.top)
    .find((cell) => isNameLike(withoutIcon(cell.raw)));
  if (!last) return null;
  const first = id.page.find((cell) => isNameLike(withoutIcon(cell.raw)) && wrappedCells(cell).includes(last));
  return nameFrom(first ?? last);
}

/** The name starting on this line, joined with the lines it wraps onto. */
function nameFrom(cell: Cell): string {
  return wrappedCells(cell)
    .map((line) => withoutIcon(line.raw))
    .join(" ");
}

/** The cell and the lines its text wraps onto: directly below, with the same left edge and size. */
function wrappedCells(first: Cell): Cell[] {
  const lines = [first];
  for (let last = first; ; ) {
    const next = first.page.find(
      (cell) =>
        cell.top > last.top &&
        cell.top - last.bottom < 0.7 * last.height &&
        Math.abs(cell.left - first.left) < 2 * last.height &&
        Math.abs(cell.height - last.height) < 0.2 * last.height,
    );
    const text = next && withoutIcon(next.raw);
    if (!next || !text || /\d/.test(text) || !isNameLike(text) || builtInOperatorAtStart(text)) return lines;
    lines.push(next);
    last = next;
  }
}

/** Could be a station's name: words, and nothing else a Receipt shows. */
function isNameLike(text: string): boolean {
  const plain = plainText(text);
  return (
    plain.replace(/[^a-z]/g, "").length >= 4 &&
    !COMPANY.test(plain) &&
    !hasEvseId(text) &&
    datesIn(plain).length === 0 &&
    !/\d\s*((kwh|kw|wh|kc|czk|min|h|hod|eur)\b|[%¢€$])|\d:\d/.test(plain) &&
    // Almost "detail", but common in station names.
    !hasKeyword(plain.replace(/\bretail\b/g, ""), OTHER_LINES) &&
    PLACE_LABELS.flat().every((label) => afterLabel(text, [label]) !== "")
  );
}

/** Drops a single misread character in front of a name (an icon): "9 Lužnicí"; not a preposition ("U Dálnice"). */
function withoutIcon(raw: string): string {
  return tidy(raw).replace(/^(?![AIKOSUVZ]\s)\S\s+(?=\p{Lu})/iu, "");
}

function tidy(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}
