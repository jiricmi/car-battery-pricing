// What a Public Session's form shows of its Estimate besides the Price band
// cards (docs/spec.md §5.1, §5.3): the Idle amount field, and in the Session
// editor the calculation.
import { bandCards, editedPublicSession, type PublicForm } from "./band-cards.ts";
import type { Doc } from "./doc.ts";
import { workOutAmount } from "./estimate.ts";
import { formatCost, formatKwh, formatPriceListPrice } from "./format.ts";
import { isBlank } from "./parse.ts";
import { typedOperator } from "./public-details.ts";
import { calculatePublic } from "./session-calc.ts";
import { publicDraftInputs } from "./session-draft.ts";

/** What the Operators say about standing at the charger. */
const IDLE_HINTS: Readonly<Record<string, string>> = {
  PRE: "PRE počítá stání už do doby. Zadejte jen to, co faktura účtuje navíc.",
  "ČEZ": "ČEZ účtuje 2 Kč/min od 11. minuty po konci nabíjení.",
};

/** The same for Ceníky (docs/spec.md §5.7): a fee that can come before the free minutes run out. */
export const LEAVE_AFTER_CHARGING: Readonly<Record<string, string>> = {
  "ČEZ": "Po dobití odjeďte do 10 min, pak 2 Kč/min, i když minuty zdarma ještě běží.",
};

export type IdleField = {
  /** `false`: only "＋ Přidat prostoj (Kč)", which opens it by setting `idle` to "". */
  open: boolean;
  hint: string | null;
};

/** The Idle amount field; `null` when the amount is entered or can't be worked out, so there's nothing to add it to. */
export function idleField(doc: Doc, draft: PublicForm): IdleField | null {
  if (draft.kind !== "public") return null;
  const editedEstimate = editedPublicSession(doc, draft)?.estimate === true;
  const hasPriceList = (bandCards(doc, draft)?.cards.length ?? 0) > 0;
  if (!editedEstimate && (!hasPriceList || !isBlank(draft.amount))) return null;
  const operator = typedOperator(draft.details);
  return {
    open: editedEstimate || draft.idle !== undefined,
    hint: Object.hasOwn(IDLE_HINTS, operator) ? IDLE_HINTS[operator]! : null,
  };
}

export type EstimateCalculation = {
  /** "38,40 kWh × 14 Kč + 4 min × 2 Kč + prostoj 40 Kč = 585,60 Kč" */
  text: string;
  /** "Ceník PRE START, pásmo UFC" */
  source: string;
};

/**
 * How the edited Estimate is worked out from the form, also while an
 * invoiced amount is typed; `null` when it can't be, or for any other Session.
 */
export function estimateCalculation(doc: Doc, draft: PublicForm): EstimateCalculation | null {
  const edited = editedPublicSession(doc, draft);
  if (draft.kind !== "public" || !edited?.estimate) return null;
  const calc = calculatePublic(doc.settings, draft.date, { ...publicDraftInputs(draft), amount: "" }, edited);
  if (!calc.ok || calc.pricing === null) return null;
  const { kwh, idle, pricing, amount } = calc;
  const over = workOutAmount(pricing, { kwh, duration: calc.details.duration, idle })?.over ?? 0;
  const parts = [`${formatKwh(kwh)} × ${formatPriceListPrice(pricing.pricePerKwh)} Kč`];
  if (over > 0) parts.push(`${over} min × ${formatPriceListPrice(pricing.feePerMinute)} Kč`);
  if (idle !== null) parts.push(`prostoj ${formatPriceListPrice(idle)} Kč`);
  return { text: `${parts.join(" + ")} = ${formatCost(amount)}`, source: `Ceník ${pricing.priceList}, pásmo ${pricing.band}` };
}
