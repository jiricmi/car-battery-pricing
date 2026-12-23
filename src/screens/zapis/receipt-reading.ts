// Reading a Receipt into the Zápis draft (docs/spec.md §5.1). Kept outside
// the DOM like the draft, so it goes on across re-renders and tab switches;
// the form shown last is told about every change.
import type { AppController } from "../../app/controller.ts";
import { recognizeReceipt } from "../../adapters/receipt-ocr.ts";
import { fillFromReceipt, receiptFailureText, type ReceiptText } from "../../core/index.ts";
import { currentDraft, setDraft } from "./draft.ts";

type ReadingState =
  | { phase: "idle" }
  | { phase: "reading" }
  /** Read, but the form is on Doma: filled in once it's back on Veřejně. */
  | { phase: "waiting"; text: ReceiptText }
  | { phase: "failed"; error: string };

let state: ReadingState = { phase: "idle" };
/** The last reading started or cancelled; the result of any earlier one is dropped. */
let latest = 0;
let onChange: () => void = () => {};

/** The form that shows the reading; it replaces the one rendered before. */
export function onReceiptChange(listener: () => void): void {
  onChange = listener;
}

export function isReadingReceipt(): boolean {
  return state.phase === "reading" || state.phase === "waiting";
}

/** Why the last Receipt filled in nothing (Czech), "" when it didn't fail. */
export function receiptError(): string {
  return state.phase === "failed" ? state.error : "";
}

export async function startReadingReceipt(app: AppController, file: Blob): Promise<void> {
  const reading = ++latest;
  state = { phase: "reading" };
  onChange();
  const result = await recognizeReceipt(file);
  if (reading !== latest) return;
  state = result.ok
    ? { phase: "waiting", text: result.text }
    : { phase: "failed", error: receiptFailureText(result.error) };
  fillWaitingReceipt(app);
  onChange();
}

/**
 * Fills the draft as it is now from a Receipt already read. Only on
 * Veřejně: the date is shared with Doma, where it would change unnoticed.
 */
export function fillWaitingReceipt(app: AppController): void {
  const { now } = app.context();
  const draft = currentDraft(now);
  if (state.phase !== "waiting" || draft.kind !== "public") return;
  const filled = fillFromReceipt(app.doc, draft, state.text, now);
  if (filled.ok) setDraft(filled.draft);
  state = filled.ok ? { phase: "idle" } : { phase: "failed", error: filled.error };
}

/** "Zrušit", or a Public Session was logged: a result that arrives later is dropped. */
export function dropReceipt(): void {
  latest++;
  state = { phase: "idle" };
  onChange();
}
