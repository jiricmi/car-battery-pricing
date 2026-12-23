// Filling the Zápis draft from a Receipt (docs/spec.md §4, §5.1): which
// values go into the Veřejně fields and the note under each saying where its
// value came from or why it's empty. What the user typed is never replaced
// on its own. A field the user edits loses its note, so a note also marks
// the values a second Receipt may clear.
import { localDate } from "../dates.ts";
import type { Doc } from "../doc.ts";
import { formatCost, formatKwh, formatPower, formatTyped } from "../format.ts";
import type { LogDraft } from "../log-preview.ts";
import { sameByMatching } from "../matching.ts";
import { round2 } from "../money.ts";
import { formatDay } from "../month-format.ts";
import { canonicalOperator } from "../operators.ts";
import { isBlank, parseDecimal } from "../parse.ts";
import { prefillFromPlace } from "../places.ts";
import { ratedPowerDraft } from "../public-details.ts";
import type { ReceiptText } from "./layout.ts";
import { readReceipt, type EmptyReason, type ReceiptField, type ReceiptFields } from "./read-receipt.ts";

/** The note under a field after reading a Receipt; `text` is what it shows. */
export type ReceiptNote =
  /** The value is the Receipt's; `typed` when the user had typed the same one. */
  | { kind: "receipt"; text: string; typed: boolean }
  /** Filled in from the last Session at the Place; `otherwise` is the note without it. */
  | { kind: "history"; text: string; otherwise: ReceiptNote | undefined }
  /** The user's value was kept; `takeOffered` replaces it with `value`, given as typed. */
  | { kind: "offered"; text: string; value: string }
  /** The Receipt doesn't give the value. */
  | { kind: "empty"; text: string };

export type ReceiptNotes = Partial<Record<ReceiptField, ReceiptNote>>;

/** The Zápis draft with the notes of the last Receipt; `{}` before any and after logging. */
export type ReceiptDraft = LogDraft & { receiptNotes: ReceiptNotes };

/** Why a Receipt fills in nothing; the last two are the file's, before any text is read. */
export type ReceiptFailure = "nothing" | "several" | "password" | "unreadable";

const FAILURE_TEXTS: Record<ReceiptFailure, string> = {
  nothing: "Na obrázku se nepodařilo přečíst žádné údaje o nabíjení. Zkuste ostřejší snímek, nebo je vyplňte ručně.",
  several: "Na dokladu je víc nabíjení. Zapište je po jednom, třeba ze snímku detailu v aplikaci.",
  password: "PDF je chráněný heslem. Pořiďte snímek obrazovky otevřeného dokladu a vyberte ten.",
  unreadable: "Soubor se nepodařilo otevřít. Vyberte obrázek nebo PDF.",
};

/** What to tell the user, Czech. The form stays as it was. */
export function receiptFailureText(failure: ReceiptFailure): string {
  return FAILURE_TEXTS[failure];
}

const FIELDS: readonly ReceiptField[] = ["date", "publicKwh", "amount", "place", "operator", "power"];

const FROM_RECEIPT = "✓ Z dokladu";
const FROM_HISTORY = "↺ Podle posledního nabíjení na tomto místě";

const MISSING_TEXTS: Record<ReceiptField, string> = {
  date: "○ Datum na dokladu není.",
  publicKwh: "○ Nabité kWh na dokladu nejsou.",
  amount: "○ Částka na dokladu není.",
  place: "○ Název stanice se nepodařilo poznat.",
  operator: "○ Provozovatel na dokladu není.",
  power: "○ Výkon stanice na dokladu není.",
};

const UNCLEAR_TEXTS: Record<ReceiptField, string> = {
  date: "○ Na dokladu je víc různých dat.",
  publicKwh: "○ Na dokladu je víc různých hodnot kWh.",
  amount: "○ Na dokladu je víc různých částek.",
  place: MISSING_TEXTS.place,
  operator: "○ Na dokladu je víc různých provozovatelů.",
  power: "○ Na dokladu je víc různých výkonů stanice.",
};

function emptyText(field: ReceiptField, reason: EmptyReason): string {
  switch (reason) {
    case "missing":
      return MISSING_TEXTS[field];
    case "unclear":
      return UNCLEAR_TEXTS[field];
    case "unreadable":
      return "○ Hodnotu kWh se nepodařilo spolehlivě přečíst.";
    case "otherCurrency":
      return "○ Částka na dokladu není v Kč.";
    case "future":
      return "○ Datum na dokladu je v budoucnosti.";
  }
}

export type FillResult = { ok: true; draft: ReceiptDraft } | { ok: false; error: string };

/**
 * The draft after reading a Receipt: what a previous one filled in and the
 * user didn't edit is cleared, then the empty fields are filled in from this
 * one and, by the Place now in the form, the Operator and Rated power from
 * history. On an error (Czech) the draft stays as it was.
 */
export function fillFromReceipt(doc: Doc, draft: ReceiptDraft, receipt: ReceiptText, now: Date): FillResult {
  const reading = readReceipt(doc, receipt, now);
  if (reading.outcome !== "read") return { ok: false, error: receiptFailureText(reading.outcome) };
  const today = localDate(now);
  const values = asTyped(reading.fields);

  let filled: ReceiptDraft = { ...withoutFilledValues(draft, today), receiptNotes: {} };
  for (const field of FIELDS) {
    const found = values[field];
    if ("reason" in found) {
      filled = withNote(filled, field, { kind: "empty", text: emptyText(field, found.reason) });
    } else if (!isTyped(filled, field, today)) {
      filled = withReceiptValue(filled, field, found.value);
    } else if (isSameValue(filled, field, found.value)) {
      filled = withNote(filled, field, { kind: "receipt", text: FROM_RECEIPT, typed: true });
    } else {
      filled = withNote(filled, field, { kind: "offered", text: `Na dokladu je ${found.shown}.`, value: found.value });
    }
  }
  return { ok: true, draft: withHistory(doc, filled) };
}

/**
 * "Použít": the field takes the value offered under it. With the Receipt's
 * Place, the Operator and Rated power from history follow it. A field with
 * nothing offered stays.
 */
export function takeOffered(doc: Doc, draft: ReceiptDraft, field: ReceiptField): ReceiptDraft {
  const note = draft.receiptNotes[field];
  if (note?.kind !== "offered") return draft;
  const taken = withReceiptValue(draft, field, note.value);
  return field === "place" ? withHistory(doc, withoutHistory(taken)) : taken;
}

/** The user changed something in the form: the fields with another value lose their notes. */
export function withReceiptDraftEdit(draft: ReceiptDraft, change: Partial<LogDraft>): ReceiptDraft {
  const edited = { ...draft, ...change };
  const receiptNotes = { ...draft.receiptNotes };
  for (const field of FIELDS) if (!sameField(draft, edited, field)) delete receiptNotes[field];
  return { ...edited, receiptNotes };
}

function sameField(a: LogDraft, b: LogDraft, field: ReceiptField): boolean {
  if (fieldValue(a, field) !== fieldValue(b, field)) return false;
  if (field === "operator") return a.details.operatorOther === b.details.operatorOther;
  return field !== "power" || a.details.powerOther === b.details.powerOther;
}

/** A value as it goes into the form and as the offer shows it. */
type TypedValue = { value: string; shown: string } | { reason: EmptyReason };

/** The values read as they'd be typed; kWh rounded as it would be stored. */
function asTyped(fields: ReceiptFields): Record<ReceiptField, TypedValue> {
  const { date, publicKwh, amount, place, operator, power } = fields;
  return {
    date: date.value === null ? date : { value: date.value, shown: formatDay(date.value) },
    publicKwh:
      publicKwh.value === null
        ? publicKwh
        : { value: formatTyped(round2(publicKwh.value)), shown: formatKwh(publicKwh.value) },
    amount: amount.value === null ? amount : { value: formatTyped(amount.value), shown: formatCost(amount.value) },
    place: place.value === null ? place : { value: place.value, shown: `„${place.value}“` },
    operator: operator.value === null ? operator : { value: operator.value, shown: operator.value },
    power: power.value === null ? power : { value: formatTyped(power.value), shown: formatPower(power.value) },
  };
}

function fieldValue(draft: LogDraft, field: ReceiptField): string {
  switch (field) {
    case "date":
    case "publicKwh":
    case "amount":
      return draft[field];
    case "place":
    case "operator":
    case "power":
      return draft.details[field];
  }
}

/** With `value` as picked or typed; a Rated power that isn't a quick pick selects `jiný`. */
function withField(draft: ReceiptDraft, field: ReceiptField, value: string): ReceiptDraft {
  switch (field) {
    case "date":
    case "publicKwh":
    case "amount":
      return { ...draft, [field]: value };
    case "place":
      return { ...draft, details: { ...draft.details, place: value } };
    case "operator":
      return { ...draft, details: { ...draft.details, operator: value, operatorOther: false } };
    case "power":
      return { ...draft, details: { ...draft.details, ...ratedPowerDraft(parseDecimal(value)) } };
  }
}

function withNote(draft: ReceiptDraft, field: ReceiptField, note: ReceiptNote | undefined): ReceiptDraft {
  const receiptNotes = { ...draft.receiptNotes };
  if (note) receiptNotes[field] = note;
  else delete receiptNotes[field];
  return { ...draft, receiptNotes };
}

function withReceiptValue(draft: ReceiptDraft, field: ReceiptField, value: string): ReceiptDraft {
  return withNote(withField(draft, field, value), field, { kind: "receipt", text: FROM_RECEIPT, typed: false });
}

/** The user filled the field in; a date still on today counts as not typed. */
function isTyped(draft: LogDraft, field: ReceiptField, today: string): boolean {
  const value = fieldValue(draft, field);
  return !isBlank(value) && !(field === "date" && value === today);
}

function isSameValue(draft: LogDraft, field: ReceiptField, value: string): boolean {
  const typed = fieldValue(draft, field);
  switch (field) {
    case "date":
      return typed === value;
    case "place":
      return sameByMatching(typed, value);
    case "operator":
      return sameByMatching(canonicalOperator(typed), value);
    case "publicKwh":
    case "amount":
    case "power":
      return parseDecimal(typed) === parseDecimal(value);
  }
}

/** Without what the last Receipt filled in, from it or from history; the date is back on today. */
function withoutFilledValues(draft: ReceiptDraft, today: string): ReceiptDraft {
  const isFilled = (note: ReceiptNote | undefined): boolean =>
    note?.kind === "history" || (note?.kind === "receipt" && !note.typed);
  return FIELDS.filter((field) => isFilled(draft.receiptNotes[field])).reduce(
    (cleared, field) => withField(cleared, field, field === "date" ? today : ""),
    draft,
  );
}

const HISTORY_FIELDS = ["operator", "power"] as const;

/** The Operator and Rated power still empty, as after tapping the form's Place among the suggestions. */
function withHistory(doc: Doc, draft: ReceiptDraft): ReceiptDraft {
  const details = prefillFromPlace(doc, draft.details.place, draft.details);
  return HISTORY_FIELDS.filter((field) => details[field] !== draft.details[field]).reduce<ReceiptDraft>(
    (filled, field) => withNote(filled, field, { kind: "history", text: FROM_HISTORY, otherwise: draft.receiptNotes[field] }),
    { ...draft, details },
  );
}

/** Undoes `withHistory` where the user hasn't edited since. */
function withoutHistory(draft: ReceiptDraft): ReceiptDraft {
  return HISTORY_FIELDS.reduce((rest, field) => {
    const note = rest.receiptNotes[field];
    return note?.kind === "history" ? withNote(withField(rest, field, ""), field, note.otherwise) : rest;
  }, draft);
}
