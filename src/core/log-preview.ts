// The live preview under the Zápis form (docs/spec.md §5.1): what logging
// the draft as typed would store, and whether it can be logged yet.
import { logSession, type LogSessionInput } from "./commands/log-session.ts";
import type { CommandContext } from "./context.ts";
import type { Doc } from "./doc.ts";
import { formatCost, formatKwh, formatPricePerKwh } from "./format.ts";
import { calculateSession, PRICE_NOT_SET } from "./session-calc.ts";
import { draftInputs, isUntouched, type SessionModeDraft } from "./session-draft.ts";

/** The Zápis form as typed. */
export type LogDraft = SessionModeDraft & {
  /** "YYYY-MM-DD" from the date field. */
  date: string;
  carId: string;
  note: string;
};

export type LogPreview = {
  /** "Zapsat nabíjení" is enabled. */
  canLog: boolean;
  /** 2 dp; `null` until the inputs are valid. Known even without a price. */
  kwh: number | null;
  /** The Price per kWh it would be logged at; `null` while not set or the inputs are invalid. */
  price: number | null;
  /** kwh × price, unrounded; `null` without both. */
  cost: number | null;
  /** "51,74 kWh × 4,03 Kč/kWh = 208,51 Kč", just "51,74 kWh" without a price, else "". */
  text: string;
  /**
   * What blocks logging, Czech; "" before anything is typed and for the
   * missing price, which has its own hint.
   */
  error: string;
};

/** What `logSession` would get for the draft. */
export function logSessionInput(draft: LogDraft): LogSessionInput {
  return { date: draft.date, carId: draft.carId, note: draft.note, inputs: draftInputs(draft) };
}

/** The preview of logging `draft` now (the Car's capacity and losses, the current price). */
export function logPreview(doc: Doc, draft: LogDraft, ctx: CommandContext): LogPreview {
  const car = doc.cars.find((candidate) => candidate.id === draft.carId);
  const rates = { price: doc.settings.price, cap: car?.cap ?? 0, loss: car?.loss ?? 0 };
  const calc = calculateSession(draftInputs(draft), rates);
  const check = logSession(doc, logSessionInput(draft), ctx);

  const quiet = (error: string): boolean => error === PRICE_NOT_SET || (!calc.ok && isUntouched(draft));
  const error = check.ok || quiet(check.error) ? "" : check.error;
  if (calc.ok) {
    return {
      canLog: check.ok,
      kwh: calc.kwh,
      price: calc.price,
      cost: calc.cost,
      text: `${formatKwh(calc.kwh)} × ${formatPricePerKwh(calc.price)} = ${formatCost(calc.cost)}`,
      error,
    };
  }
  const kwh = calc.kwh ?? null;
  return { canLog: false, kwh, price: null, cost: null, text: kwh === null ? "" : formatKwh(kwh), error };
}
