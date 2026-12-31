// The live preview in the display of Zápis (docs/spec.md §5.1): what logging
// the draft as typed would store, and whether it can be logged yet.
import { logSession, type LogSessionInput } from "./commands/log-session.ts";
import type { CommandContext } from "./context.ts";
import { pastDateError } from "./dates.ts";
import type { Doc, Session } from "./doc.ts";
import { formatKwh } from "./format.ts";
import { ESTIMATE_MARK, formatMarkedCost, isEstimate, SESSION_KIND_IN_TEXT } from "./month-format.ts";
import { isBlank } from "./parse.ts";
import {
  calculatePublic,
  calculateSession,
  checkAmount,
  checkKwh,
  currentSnapshot,
  effectivePrice,
  homeInputsProblem,
  PRICE_NOT_SET,
  type HomeField,
} from "./session-calc.ts";
import { draftInputs, homeDraftInputs, publicDraftInputs, type SessionModeDraft } from "./session-draft.ts";

/** The Zápis form as typed. */
export type LogDraft = SessionModeDraft & {
  /** "YYYY-MM-DD" from the date field. */
  date: string;
  note: string;
};

/** What the display shows for a form as typed. */
export type SessionPreview = {
  /** 2 dp; `null` until the inputs are valid. Known even without a Price per kWh. */
  kwh: number | null;
  /** Home: the Price per kWh. Public: the effective one, `null` when free. `null` until known. */
  price: number | null;
  /** The Session cost, unrounded; `null` until known. */
  cost: number | null;
  /** The cost is an Estimate, to be marked `odhad`. */
  estimate: boolean;
  /** Home in pct mode: percent before and after charging, `null` until the inputs are valid. */
  battery: { before: number | null; after: number | null } | null;
  /** What is wrong or missing, Czech (`PRICE_NOT_SET` before anything else); `null` = the form is valid. */
  problem: string | null;
  /** The fields to show as invalid, never an empty one. */
  invalid: PreviewField[];
};

export type PreviewField = "date" | HomeField | "publicKwh" | "amount";

export type LogPreview = SessionPreview & {
  /** "Zapsat nabíjení" is enabled. */
  canLog: boolean;
};

/** What `logSession` would get for the draft. */
export function logSessionInput(draft: LogDraft): LogSessionInput {
  return { date: draft.date, note: draft.note, inputs: draftInputs(draft) };
}

/** The preview of logging `draft` now (the Battery, the current price). */
export function logPreview(doc: Doc, draft: LogDraft, ctx: CommandContext): LogPreview {
  // Whether it can be logged and why not is what `logSession` says.
  const dryRun = logSession(doc, logSessionInput(draft), ctx);
  const needsPrice = draft.kind === "home" && doc.settings.price === null;
  const wrongDate = draft.date !== "" && pastDateError(draft.date, ctx.now) !== null;
  return {
    canLog: dryRun.ok,
    problem: dryRun.ok ? null : needsPrice ? PRICE_NOT_SET : dryRun.error,
    invalid: [...(wrongDate ? (["date"] as const) : []), ...invalidInputs(draft)],
    ...(draft.kind === "public" ? publicValues(doc, draft) : homeValues(doc, draft)),
  };
}

type Values = Pick<SessionPreview, "kwh" | "price" | "cost" | "estimate" | "battery">;

function homeValues(doc: Doc, draft: LogDraft): Values {
  const calc = calculateSession(homeDraftInputs(draft), currentSnapshot(doc.settings));
  const battery = draft.mode === "pct" ? { before: null, after: null } : null;
  if (!calc.ok) return { kwh: calc.kwh ?? null, price: null, cost: null, estimate: false, battery };
  const { kwh, price, cost, fields } = calc;
  return { kwh, price, cost, estimate: false, battery: fields.mode === "pct" ? { before: fields.p1, after: fields.p2 } : null };
}

function publicValues(doc: Doc, draft: LogDraft): Values {
  const calc = calculatePublic(doc.settings, draft.date, publicDraftInputs(draft));
  if (!calc.ok) return { kwh: null, price: null, cost: null, estimate: false, battery: null };
  const { kwh, amount, estimate } = calc;
  return { kwh, price: effectivePrice(kwh, amount), cost: amount, estimate, battery: null };
}

function invalidInputs(draft: LogDraft): PreviewField[] {
  if (draft.kind === "home") return homeInputsProblem(homeDraftInputs(draft))?.fields ?? [];
  const { publicKwh, amount } = draft;
  const invalid: PreviewField[] = [];
  if (!isBlank(publicKwh) && !checkKwh(publicKwh).ok) invalid.push("publicKwh");
  if (!isBlank(amount) && !checkAmount(amount).ok) invalid.push("amount");
  return invalid;
}

/** After logging: "Zapsáno doma: 51,74 kWh · 208,51 Kč", "Zapsáno veřejně: 20,00 kWh · zdarma", an Estimate "… · ≈ 545,60 Kč (odhad)". */
export function loggedToast(session: Session): string {
  return `Zapsáno ${SESSION_KIND_IN_TEXT[session.kind]}: ${formatKwh(session.kwh)} · ${formatMarkedCost(session)}${isEstimate(session) ? ` (${ESTIMATE_MARK})` : ""}`;
}
