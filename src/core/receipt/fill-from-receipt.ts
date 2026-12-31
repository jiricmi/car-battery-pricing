// Filling the Zápis draft from a Receipt (docs/spec.md §4, §5.1): which
// values go into the Veřejně fields and the note under each saying where its
// value came from or why it's empty. What the user typed is never replaced
// on its own. A field the user edits loses its note, so a note also marks
// the values a second Receipt may clear.
import { localDate } from "../dates.ts";
import type { Doc } from "../doc.ts";
import { checkDuration, durationDraft } from "../duration.ts";
import { formatCost, formatDay, formatKwh, formatPower, formatTyped } from "../format.ts";
import type { LogDraft } from "../log-preview.ts";
import { sameByMatching } from "../matching.ts";
import { round2 } from "../money.ts";
import { canonicalOperator } from "../operators.ts";
import { isBlank, parseDecimal } from "../parse.ts";
import { prefillFromPlace } from "../places.ts";
import { ratedPowerDraft } from "../public-details.ts";
import { withoutBeatenAmount, withoutStaleBand } from "../session-draft.ts";
import type { ReceiptText } from "./layout.ts";
import { readReceipt, RECEIPT_FIELDS, type EmptyReason, type ReceiptField, type ReceiptFields } from "./read-receipt.ts";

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

/** The Zápis draft as a Receipt fills it in. */
export type ReceiptDraft = LogDraft & {
  /** The day the form was started, its default date: a date still on it isn't typed. */
  startedOn: string;
  /** The notes of the last Receipt; `{}` before any and after logging. */
  receiptNotes: ReceiptNotes;
};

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

const FROM_RECEIPT = "✓ Z dokladu";
const FROM_HISTORY = "↺ Podle posledního nabíjení na tomto místě";

const MISSING_TEXTS: Record<ReceiptField, string> = {
  date: "○ Datum na dokladu není.",
  publicKwh: "○ Nabité kWh na dokladu nejsou.",
  duration: "○ Doba na dokladu není.",
  amount: "○ Částka na dokladu není.",
  place: "○ Název stanice se nepodařilo poznat.",
  operator: "○ Provozovatel na dokladu není.",
  power: "○ Výkon stanice na dokladu není.",
};

const UNCLEAR_TEXTS: Record<ReceiptField, string> = {
  date: "○ Na dokladu je víc různých dat.",
  publicKwh: "○ Na dokladu je víc různých hodnot kWh.",
  duration: "○ Doba na dokladu není jednoznačná.",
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
      return `○ ${field === "amount" ? "Částku" : field === "duration" ? "Dobu" : "Hodnotu kWh"} se nepodařilo spolehlivě přečíst.`;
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
 * history. AC / DC is always this Receipt's; it stays when the user edits the
 * Operator or Rated power, as it may be what decides the band for a typed
 * one. On an error (Czech) the draft stays as it was.
 */
export function fillFromReceipt(doc: Doc, draft: ReceiptDraft, receipt: ReceiptText, now: Date): FillResult {
  const reading = readReceipt(doc, receipt, now);
  if (reading.outcome !== "read") return { ok: false, error: receiptFailureText(reading.outcome) };
  const today = localDate(now);
  const values = formValues(reading.fields);

  let filled: ReceiptDraft = { ...withoutFilledValues(draft, today), current: reading.current, receiptNotes: {} };
  for (const field of RECEIPT_FIELDS) {
    const found = values[field];
    if ("reason" in found) {
      filled = withNote(filled, field, { kind: "empty", text: emptyText(field, found.reason) });
    } else if (!isTyped(filled, field, today)) {
      filled = withReceiptValue(filled, field, found.value);
    } else if (FORM_FIELDS[field].same(FORM_FIELDS[field].get(filled), found.value)) {
      filled = withNote(filled, field, { kind: "receipt", text: FROM_RECEIPT, typed: true });
    } else {
      filled = withNote(filled, field, { kind: "offered", text: `Na dokladu je ${found.shown}.`, value: found.value });
    }
  }
  return { ok: true, draft: withoutStaleBand(draft, withHistory(doc, filled)) };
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
  return withoutStaleBand(draft, field === "place" ? withHistory(doc, withoutHistory(taken)) : taken);
}

/**
 * The user changed something in the form: the fields with another value lose
 * their notes. With another Place, the values from the old one's history go;
 * so does a tapped Price band with another Operator, Rated power or date.
 */
export function withReceiptDraftEdit(draft: ReceiptDraft, change: Partial<LogDraft>): ReceiptDraft {
  const edited = { ...draft, ...withoutBeatenAmount(change) };
  const receiptNotes = { ...draft.receiptNotes };
  for (const field of RECEIPT_FIELDS) if (!sameField(draft, edited, field)) delete receiptNotes[field];
  const noted = { ...edited, receiptNotes };
  const samePlace = sameByMatching(draft.details.place, edited.details.place);
  return withoutStaleBand(draft, samePlace ? noted : withoutHistory(noted));
}

function sameField(a: LogDraft, b: LogDraft, field: ReceiptField): boolean {
  if (FORM_FIELDS[field].get(a) !== FORM_FIELDS[field].get(b)) return false;
  if (field === "operator") return a.details.operatorOther === b.details.operatorOther;
  return field !== "power" || a.details.powerOther === b.details.powerOther;
}

/** The Receipt's value as it goes into the form and as the offer shows it. */
type FormValue = { value: string; shown: string } | { reason: EmptyReason };

/** The values read, as they go into the form; kWh rounded as it would be stored. */
function formValues(fields: ReceiptFields): Record<ReceiptField, FormValue> {
  const { date, publicKwh, duration, amount, place, operator, power } = fields;
  return {
    date: date.value === null ? date : { value: date.value, shown: formatDay(date.value) },
    publicKwh:
      publicKwh.value === null
        ? publicKwh
        : { value: formatTyped(round2(publicKwh.value)), shown: formatKwh(publicKwh.value) },
    duration: duration.value === null ? duration : { value: durationDraft(duration.value), shown: shownDuration(duration.value) },
    amount: amount.value === null ? amount : { value: formatTyped(amount.value), shown: formatCost(amount.value) },
    place: place.value === null ? place : { value: place.value, shown: `„${place.value}“` },
    operator: operator.value === null ? operator : { value: operator.value, shown: operator.value },
    power: power.value === null ? power : { value: formatTyped(power.value), shown: formatPower(power.value) },
  };
}

/** As typed, minutes with their unit: "50 min", "1:55", "2:36:10". */
function shownDuration(duration: number): string {
  const typed = durationDraft(duration);
  return typed.includes(":") ? typed : `${typed} min`;
}

/** How a field is kept in the draft. */
type FormField = {
  get: (draft: LogDraft) => string;
  /** With `value` as picked or typed. */
  set: (draft: ReceiptDraft, value: string) => ReceiptDraft;
  /** The value typed means the same as the Receipt's. */
  same: (typed: string, value: string) => boolean;
};

const sameNumber = (typed: string, value: string): boolean => parseDecimal(typed) === parseDecimal(value);

const durationOf = (typed: string): number | null => {
  const checked = checkDuration(typed);
  return checked.ok ? checked.duration : null;
};

const withDetails = (draft: ReceiptDraft, details: Partial<LogDraft["details"]>): ReceiptDraft => ({
  ...draft,
  details: { ...draft.details, ...details },
});

const FORM_FIELDS: Record<ReceiptField, FormField> = {
  date: {
    get: (draft) => draft.date,
    set: (draft, date) => ({ ...draft, date }),
    same: (typed, value) => typed === value,
  },
  publicKwh: {
    get: (draft) => draft.publicKwh,
    set: (draft, publicKwh) => ({ ...draft, publicKwh }),
    same: sameNumber,
  },
  duration: {
    get: (draft) => draft.details.duration,
    set: (draft, duration) => withDetails(draft, { duration }),
    same: (typed, value) => durationOf(typed) === durationOf(value),
  },
  amount: {
    get: (draft) => draft.amount,
    set: (draft, amount) => ({ ...draft, amount }),
    same: sameNumber,
  },
  place: {
    get: (draft) => draft.details.place,
    set: (draft, place) => withDetails(draft, { place }),
    same: sameByMatching,
  },
  operator: {
    get: (draft) => draft.details.operator,
    set: (draft, operator) => withDetails(draft, { operator, operatorOther: false }),
    same: (typed, value) => sameByMatching(canonicalOperator(typed), value),
  },
  power: {
    get: (draft) => draft.details.power,
    // One that isn't a quick pick selects `jiný`.
    set: (draft, power) => withDetails(draft, ratedPowerDraft(parseDecimal(power))),
    same: sameNumber,
  },
};

function withNote(draft: ReceiptDraft, field: ReceiptField, note: ReceiptNote | undefined): ReceiptDraft {
  const receiptNotes = { ...draft.receiptNotes };
  if (note) receiptNotes[field] = note;
  else delete receiptNotes[field];
  return { ...draft, receiptNotes };
}

function withReceiptValue(draft: ReceiptDraft, field: ReceiptField, value: string): ReceiptDraft {
  return withNote(FORM_FIELDS[field].set(draft, value), field, { kind: "receipt", text: FROM_RECEIPT, typed: false });
}

/** The user filled the field in; a date still on today or the form's default counts as not typed. */
function isTyped(draft: ReceiptDraft, field: ReceiptField, today: string): boolean {
  const value = FORM_FIELDS[field].get(draft);
  return !isBlank(value) && !(field === "date" && (value === today || value === draft.startedOn));
}

/** Without what the last Receipt filled in, from it or from history; the date is back on today. */
function withoutFilledValues(draft: ReceiptDraft, today: string): ReceiptDraft {
  const isFilled = (note: ReceiptNote | undefined): boolean =>
    note?.kind === "history" || (note?.kind === "receipt" && !note.typed);
  return RECEIPT_FIELDS.filter((field) => isFilled(draft.receiptNotes[field])).reduce(
    (cleared, field) => FORM_FIELDS[field].set(cleared, field === "date" ? today : ""),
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
    return note?.kind === "history" ? withNote(FORM_FIELDS[field].set(rest, ""), field, note.otherwise) : rest;
  }, draft);
}
