// The live preview under the Zápis form (docs/spec.md §5.1): what logging
// the draft as typed would store, and whether it can be logged yet.
import { bandCards } from "./band-cards.ts";
import { logSession, type LogSessionInput } from "./commands/log-session.ts";
import type { CommandResult } from "./command.ts";
import type { CommandContext } from "./context.ts";
import type { Doc, Session } from "./doc.ts";
import { formatCost, formatEstimate, formatKwh, formatPricePerKwh } from "./format.ts";
import { ESTIMATE_MARK, formatMarkedCost, isEstimate, SESSION_KIND_IN_TEXT } from "./month-format.ts";
import { calculatePublic, calculateSession, currentSnapshot, effectivePrice, PRICE_NOT_SET } from "./session-calc.ts";
import { draftInputs, homeDraftInputs, isUntouched, publicDraftInputs, type SessionModeDraft } from "./session-draft.ts";

/** The Zápis form as typed. */
export type LogDraft = SessionModeDraft & {
  /** "YYYY-MM-DD" from the date field. */
  date: string;
  note: string;
};

export type LogPreview = {
  /** "Zapsat nabíjení" is enabled. */
  canLog: boolean;
  /** 2 dp; `null` until the inputs are valid. Known even without a price. */
  kwh: number | null;
  /** The Price per kWh a Home Session would be logged at; `null` for Public, while not set or the inputs are invalid. */
  price: number | null;
  /** The Session cost, unrounded; `null` until known. */
  cost: number | null;
  /**
   * Home "51,74 kWh × 4,03 Kč/kWh = 208,51 Kč", just "51,74 kWh" without a
   * price; Public "51,74 kWh za 494,95 Kč (9,57 Kč/kWh)" or "20,00 kWh
   * zdarma", an Estimate "51,74 kWh za ≈ 545,60 Kč"; else "".
   */
  text: string;
  /** The cost is an Estimate, to be marked `odhad`. */
  estimate: boolean;
  /**
   * What blocks logging, Czech; "" before anything is typed and for what
   * has its own hint: the missing price, and what the Price band cards say.
   */
  error: string;
};

/** What `logSession` would get for the draft. */
export function logSessionInput(draft: LogDraft): LogSessionInput {
  return { date: draft.date, note: draft.note, inputs: draftInputs(draft) };
}

/** The preview of logging `draft` now (the Battery, the current price). */
export function logPreview(doc: Doc, draft: LogDraft, ctx: CommandContext): LogPreview {
  const dryRun = logSession(doc, logSessionInput(draft), ctx);
  return draft.kind === "public" ? publicPreview(doc, draft, dryRun) : homePreview(doc, draft, dryRun);
}

/** `dryRun`: what `logSession` returns for the draft, so whether it can be logged and why not. */
function homePreview(doc: Doc, draft: LogDraft, dryRun: CommandResult): LogPreview {
  const calc = calculateSession(homeDraftInputs(draft), currentSnapshot(doc.settings));

  const quiet = (error: string): boolean => error === PRICE_NOT_SET || (!calc.ok && isUntouched(draft));
  const error = dryRun.ok || quiet(dryRun.error) ? "" : dryRun.error;
  if (calc.ok) {
    return {
      canLog: dryRun.ok,
      kwh: calc.kwh,
      price: calc.price,
      cost: calc.cost,
      text: `${formatKwh(calc.kwh)} × ${formatPricePerKwh(calc.price)} = ${formatCost(calc.cost)}`,
      estimate: false,
      error,
    };
  }
  const kwh = calc.kwh ?? null;
  return { canLog: false, kwh, price: null, cost: null, text: kwh === null ? "" : formatKwh(kwh), estimate: false, error };
}

function publicPreview(doc: Doc, draft: LogDraft, dryRun: CommandResult): LogPreview {
  const calc = calculatePublic(doc.settings, draft.date, publicDraftInputs(draft));
  const quiet = (error: string): boolean => (!calc.ok && isUntouched(draft)) || error === bandCards(doc, draft)?.hint;
  const error = dryRun.ok || quiet(dryRun.error) ? "" : dryRun.error;
  if (!calc.ok) return { canLog: false, kwh: null, price: null, cost: null, text: "", estimate: false, error };
  return {
    canLog: dryRun.ok,
    kwh: calc.kwh,
    price: null,
    cost: calc.amount,
    text: publicPreviewText(calc),
    estimate: calc.estimate,
    error,
  };
}

function publicPreviewText({ kwh, amount, estimate }: { kwh: number; amount: number; estimate: boolean }): string {
  if (estimate) return `${formatKwh(kwh)} za ${formatEstimate(amount)}`;
  const effective = effectivePrice(kwh, amount);
  return effective === null
    ? `${formatKwh(kwh)} zdarma`
    : `${formatKwh(kwh)} za ${formatCost(amount)} (${formatPricePerKwh(effective)})`;
}

/** After logging: "Zapsáno doma: 51,74 kWh · 208,51 Kč", "Zapsáno veřejně: 20,00 kWh · zdarma", an Estimate "… · ≈ 545,60 Kč (odhad)". */
export function loggedToast(session: Session): string {
  return `Zapsáno ${SESSION_KIND_IN_TEXT[session.kind]}: ${formatKwh(session.kwh)} · ${formatMarkedCost(session)}${isEstimate(session) ? ` (${ESTIMATE_MARK})` : ""}`;
}
