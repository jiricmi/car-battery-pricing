// Where the text is on a Receipt (docs/spec.md §4): lines with boxes grouped
// into rows, and which text says what a value means. OCR returns lines in
// any order, often all labels first and all values after them.
import { withoutEvseIds } from "./evse-id.ts";
import { plainText } from "./keywords.ts";
import { datesIn, withoutDates } from "./receipt-dates.ts";
import { fixDigits } from "./receipt-numbers.ts";

/** One line of text with its bounding box in pixels, origin top left. */
export type ReceiptLine = {
  text: string;
  box: { left: number; top: number; right: number; bottom: number };
};

export type ReceiptPage = { width: number; height: number; lines: ReceiptLine[] };

/** The text OCR read from a Receipt. */
export type ReceiptText = { pages: ReceiptPage[] };

/** A line on its page. */
export type Cell = {
  /** As read. */
  raw: string;
  /** For reading values: misread digits fixed, EVSE IDs replaced. */
  text: string;
  /** `text` for comparing keywords. */
  plain: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  height: number;
  /** The cells of its row, left to right, this one included. */
  row: Cell[];
  /** All cells of its page. */
  page: Cell[];
};

/** Reads a page into its rows, top to bottom. Pages never share a row. */
export function pageRows(page: ReceiptPage): Cell[][] {
  const lines = page.lines.filter((line) => line.text.trim() !== "");
  const rows = groupIntoRows(lines).map((row) => joinSplitNumbers(row).map(toCell));
  const cells = rows.flat();
  for (const row of rows) for (const cell of row) Object.assign(cell, { row, page: cells });
  return rows;
}

function groupIntoRows(lines: ReceiptLine[]): ReceiptLine[][] {
  const middle = ({ box }: ReceiptLine): number => (box.top + box.bottom) / 2;
  const height = ({ box }: ReceiptLine): number => box.bottom - box.top;
  const rows: { first: ReceiptLine; lines: ReceiptLine[] }[] = [];
  for (const line of [...lines].sort((a, b) => middle(a) - middle(b))) {
    const row = rows.at(-1);
    const sameRow = row && Math.abs(middle(line) - middle(row.first)) < 0.5 * Math.min(height(line), height(row.first));
    if (sameRow) row.lines.push(line);
    else rows.push({ first: line, lines: [line] });
  }
  return rows.map((row) => row.lines.sort((a, b) => a.box.left - b.box.left));
}

/** "41" and "kWh", "30" and "96 kWh", or "9,90 Kč" and "/kWh", read as two lines right next to each other are one. */
function joinSplitNumbers(row: ReceiptLine[]): ReceiptLine[] {
  const joined: ReceiptLine[] = [];
  for (const line of row) {
    const last = joined.at(-1);
    const close = last && line.box.left - last.box.right < 0.8 * (last.box.bottom - last.box.top);
    const continues =
      last &&
      ((/\d\s*$/.test(last.text) && /^\s*(\d|k\s?wh?\b|wh\b|k[cč¢]|czk)/i.test(line.text)) ||
        (/(k[cč¢]|czk|wh)\s*$/i.test(last.text) && /^\s*\//.test(line.text)));
    if (last && close && continues) {
      joined[joined.length - 1] = { text: `${last.text} ${line.text}`, box: { ...last.box, right: line.box.right } };
    } else joined.push(line);
  }
  return joined;
}

function toCell({ text: raw, box }: ReceiptLine): Cell {
  const text = withoutEvseIds(fixDigits(raw));
  return { raw, text, plain: plainText(text).trim(), ...box, height: box.bottom - box.top, row: [], page: [] };
}

/** Only a number, maybe with its unit: nothing that says what it means. */
function isBareValue(plain: string): boolean {
  return plain.replace(/kwh|czk|kc|kw|wh/g, "").replace(/[^a-z]/g, "").length < 3;
}

/** Only a date, maybe with its weekday and time. */
function isBareDate(plain: string): boolean {
  return datesIn(plain).length > 0 && isBareValue(withoutDates(plain));
}

/**
 * The plain text that says what the cell's value means: its own line; when
 * that is just the value, together with its label.
 */
export function meaningOf(cell: Cell): string {
  const label = isBareValue(cell.plain) || isBareDate(cell.plain) ? labelOf(cell) : undefined;
  return label ? `${label.plain} ${cell.plain}` : cell.plain;
}

/** The nearest label to the left in the cell's row, else the text right above. */
export function labelOf(cell: Cell): Cell | undefined {
  const isLabel = ({ plain }: Cell): boolean => (!isBareValue(plain) || !/\d/.test(plain)) && !isBareDate(plain) && /[a-z]/.test(plain);
  return cell.row.slice(0, cell.row.indexOf(cell)).filter(isLabel).at(-1) ?? labelAbove(cell);
}

function labelAbove(cell: Cell): Cell | undefined {
  const above = cell.page
    .filter(
      (other) =>
        other.bottom <= cell.top + 0.3 * cell.height &&
        cell.top - other.bottom < 2 * Math.max(cell.height, other.height) &&
        other.left < cell.right &&
        cell.left < other.right,
    )
    .sort((a, b) => b.top - a.top)[0];
  // A line with its own number labels that number, not this one ("Typ 2" and "za 1 kWh" have none).
  return above && !/\d/.test(above.plain.replace(/\btype? ?2\b|\b1 ?kwh\b/, "")) ? above : undefined;
}
