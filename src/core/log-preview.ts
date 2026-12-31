// The live preview in the display of Zápis (docs/spec.md §5.1): what logging
// the draft as typed would store, and whether it can be logged yet. The
// Session editor's (session-edit-preview.ts) is put together from the same parts.
import { logSession, type LogSessionInput } from "./commands/log-session.ts";
import { minutesBar, type MinutesBar } from "./band-cards.ts";
import type { CommandContext } from "./context.ts";
import { pastDateError } from "./dates.ts";
import type { Doc, PublicSession, Session } from "./doc.ts";
import { checkDuration } from "./duration.ts";
import { checkIdle } from "./estimate.ts";
import { formatKwh } from "./format.ts";
import { ESTIMATE_MARK, formatMarkedCost, isEstimate, SESSION_KIND_IN_TEXT } from "./month-format.ts";
import { isBlank, parseDecimal } from "./parse.ts";
import { checkRatedPower } from "./public-details.ts";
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
  type PricingSnapshot,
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
  /** Public: the free minutes used and the minutes over, known even without kWh; `null` = nothing to show. */
  minutes: MinutesBar | null;
  /** What is wrong or missing, Czech (`PRICE_NOT_SET` before anything else); `null` = the form is valid. */
  problem: string | null;
  /** The fields to show as invalid, never an empty one. */
  invalid: PreviewField[];
};

export type PreviewField = "date" | HomeField | "publicKwh" | "amount" | "power" | "duration" | "idle" | "price" | "cap" | "loss";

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
  return {
    canLog: dryRun.ok,
    problem: dryRun.ok ? null : needsPrice ? PRICE_NOT_SET : dryRun.error,
    invalid: [...(isWrongDate(draft.date, ctx) ? (["date"] as const) : []), ...invalidInputs(draft)],
    minutes: minutesBar(doc, draft),
    ...(draft.kind === "public" ? publicValues(doc, draft) : homeValues(draft, currentSnapshot(doc.settings))),
  };
}

/** The date is there and can't be logged. */
export function isWrongDate(date: string, ctx: CommandContext): boolean {
  return date !== "" && pastDateError(date, ctx.now) !== null;
}

type Values = Pick<SessionPreview, "kwh" | "price" | "cost" | "estimate" | "battery">;

/** A Home draft priced and converted with `snapshot`. */
export function homeValues(draft: SessionModeDraft, snapshot: PricingSnapshot): Values {
  const inputs = homeDraftInputs(draft);
  const calc = calculateSession(inputs, snapshot);
  const values = calc.ok ? { kwh: calc.kwh, price: calc.price, cost: calc.cost } : { kwh: calc.kwh ?? null, price: null, cost: null };
  if (inputs.mode !== "pct") return { ...values, estimate: false, battery: null };
  const valid = homeInputsProblem(inputs) === null;
  return {
    ...values,
    estimate: false,
    battery: { before: valid ? parseDecimal(inputs.p1) : null, after: valid ? parseDecimal(inputs.p2) : null },
  };
}

/** A Public draft; `edited` is the Public Session being edited, if any. */
export function publicValues(doc: Doc, draft: SessionModeDraft & { date: string }, edited?: PublicSession): Values {
  const calc = calculatePublic(doc.settings, draft.date, publicDraftInputs(draft), edited);
  if (!calc.ok) return { kwh: null, price: null, cost: null, estimate: false, battery: null };
  const { kwh, amount, estimate } = calc;
  return { kwh, price: effectivePrice(kwh, amount), cost: amount, estimate, battery: null };
}

/** The fields of the active kind and mode to show as invalid, in Zápis and the Session editor alike. */
export function invalidInputs(draft: SessionModeDraft): PreviewField[] {
  if (draft.kind === "home") return homeInputsProblem(homeDraftInputs(draft))?.fields ?? [];
  const { publicKwh, amount, details, idle = "" } = draft;
  const invalid: PreviewField[] = [];
  if (!isBlank(publicKwh) && !checkKwh(publicKwh).ok) invalid.push("publicKwh");
  if (!isBlank(amount) && !checkAmount(amount).ok) invalid.push("amount");
  if (!checkRatedPower(details.power).ok) invalid.push("power");
  if (!checkDuration(details.duration).ok) invalid.push("duration");
  // Its field isn't there with an entered amount.
  if (isBlank(amount) && !checkIdle(idle).ok) invalid.push("idle");
  return invalid;
}

/** After logging: "Zapsáno doma: 51,74 kWh · 208,51 Kč", "Zapsáno veřejně: 20,00 kWh · zdarma", an Estimate "… · ≈ 545,60 Kč (odhad)". */
export function loggedToast(session: Session): string {
  return `Zapsáno ${SESSION_KIND_IN_TEXT[session.kind]}: ${formatKwh(session.kwh)} · ${formatMarkedCost(session)}${isEstimate(session) ? ` (${ESTIMATE_MARK})` : ""}`;
}
