// The Session editor's form state (docs/spec.md §5.3): every field as
// typed, starting from the stored Session. Both kinds' fields stay in the
// draft, so switching kind or mode back restores what was there. Card 2
// "Platilo při zápisu" (price, cap, loss; Home only) starts from the
// Session's own snapshot; only fields the Session has no value for are
// taken from Nastavení (the price when a Public Session becomes Home,
// cap/loss when switched to pct), each time with a note.
import type { EditSessionInput } from "./commands/edit-session.ts";
import { checkModeCapLoss } from "./battery-fields.ts";
import type { Doc, Session, SessionKind, SessionMode } from "./doc.ts";
import { formatTyped } from "./format.ts";
import { isBlank } from "./parse.ts";
import { emptyPublicDetails, publicDetailsDraft } from "./public-details.ts";
import { calculateSession } from "./session-calc.ts";
import { draftInputs, homeDraftInputs, withoutBeatenAmount, withoutStaleBand, type SessionModeDraft } from "./session-draft.ts";

export type SessionEditDraft = SessionModeDraft & {
  /** The Session being edited. */
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  note: string;
  /** Card 2 "Platilo při zápisu", as typed. cap/loss apply to pct mode only. */
  price: string;
  cap: string;
  loss: string;
  /** `price` was taken from Nastavení in this edit. */
  priceFromSettings: boolean;
  /** `cap`/`loss` were taken from the Battery in this edit. */
  capLossFromBattery: boolean;
  /** `publicKwh` was prefilled from the Home calculation and not typed over since. */
  publicKwhFromHome: boolean;
};

/** The hints for fields that were filled in for the user; `null` = none. */
export type DraftNotes = {
  /** Under `Nabito (kWh)` (Public). */
  publicKwh: string | null;
  /** Under card 2 "Platilo při zápisu" (Home). */
  snapshot: string | null;
};

export function draftNotes(draft: SessionEditDraft): DraftNotes {
  if (draft.kind === "public") {
    return {
      publicKwh: draft.publicKwhFromHome ? "Převzato z výpočtu Doma, zkontrolujte podle dokladu." : null,
      snapshot: null,
    };
  }
  const capLoss = draft.capLossFromBattery && draft.mode === "pct";
  let snapshot: string | null = null;
  if (draft.priceFromSettings && capLoss) snapshot = "Cena, kapacita a ztráty převzaty z Nastavení";
  else if (draft.priceFromSettings) snapshot = "Cena převzata z Nastavení";
  else if (capLoss) snapshot = "Kapacita a ztráty převzaty z Nastavení";
  return { publicKwh: null, snapshot };
}

/** The editor's starting state for a stored Session, or `null` if it no longer exists. */
export function sessionEditDraft(doc: Doc, sessionId: string): SessionEditDraft | null {
  const session = doc.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return null;
  const common = {
    id: session.id,
    date: session.date,
    note: session.note,
    priceFromSettings: false,
    capLossFromBattery: false,
    publicKwhFromHome: false,
  };
  if (session.kind === "public") {
    return {
      ...common,
      kind: "public",
      publicKwh: formatTyped(session.kwh),
      // An Estimate isn't an entered amount; one typed replaces it.
      amount: session.estimate ? "" : formatTyped(session.amount),
      idle: session.idle === null ? "" : formatTyped(session.idle),
      details: publicDetailsDraft(session),
      // No Home side until switched to Home.
      mode: "kwh",
      p1: "",
      p2: "",
      kwh: "",
      start: "",
      end: "",
      price: "",
      cap: "",
      loss: "",
    };
  }
  return {
    ...common,
    kind: "home",
    publicKwh: "",
    amount: "",
    // Switched to Public, the details start empty (no prefill).
    details: emptyPublicDetails(),
    mode: session.mode,
    p1: session.mode === "pct" ? formatTyped(session.p1) : "",
    p2: session.mode === "pct" ? formatTyped(session.p2) : "",
    kwh: formatTyped(session.kwh),
    start: session.mode === "meter" ? formatTyped(session.start) : "",
    end: session.mode === "meter" ? formatTyped(session.end) : "",
    price: formatTyped(session.price),
    ...snapshotCapLoss(session),
  };
}

/** The Session's cap/loss snapshot as typed; empty outside pct mode. */
function snapshotCapLoss(session: Session): { cap: string; loss: string } {
  return session.kind === "home" && session.mode === "pct"
    ? { cap: formatTyped(session.cap), loss: formatTyped(session.loss) }
    : { cap: "", loss: "" };
}

/**
 * Switching the mode. Switching to pct without a cap/loss in the draft
 * (a Session logged in another mode) takes them from the Battery.
 */
export function withDraftMode(doc: Doc, draft: SessionEditDraft, mode: SessionMode): SessionEditDraft {
  const switched = { ...draft, mode };
  if (mode !== "pct" || !isBlank(draft.cap) || !isBlank(draft.loss)) return switched;
  const { battery } = doc.settings;
  return { ...switched, cap: formatTyped(battery.cap), loss: formatTyped(battery.loss), capLossFromBattery: true };
}

/**
 * Switching the kind. Home → Public prefills the Public kWh from the Home
 * calculation (unless typed); Public → Home without any Home fields gives
 * Odečet with the Public kWh and, without a price, the current Price per kWh.
 */
export function withDraftKind(doc: Doc, draft: SessionEditDraft, kind: SessionKind): SessionEditDraft {
  if (kind === draft.kind) return draft;
  const switched = { ...draft, kind };
  if (kind === "public") {
    const kwh = homeKwh(draft);
    if (kwh === null || (!isBlank(draft.publicKwh) && !draft.publicKwhFromHome)) return switched;
    return { ...switched, publicKwh: formatTyped(kwh), publicKwhFromHome: true };
  }
  const homeFields = [draft.p1, draft.p2, draft.kwh, draft.start, draft.end];
  const toHome = homeFields.every(isBlank) ? { ...switched, mode: "kwh" as const, kwh: draft.publicKwh } : switched;
  const { price } = doc.settings;
  if (!isBlank(draft.price) || price === null) return toHome;
  return { ...toHome, price: formatTyped(price), priceFromSettings: true };
}

/**
 * The user changed something in the form. "Odhad sedí" clears an invoiced
 * amount typed before, and is off again once the amount may be another one.
 */
export function withDraftEdit(before: SessionEditDraft, change: Partial<SessionEditDraft>): SessionEditDraft {
  const after = withoutStaleBand(before, { ...before, ...withoutBeatenAmount(change) });
  if (change.confirmed) return { ...after, amount: "" };
  return after.confirmed && !sameAmountInputs(before, after) ? { ...after, confirmed: false } : after;
}

/** What the amount of a Public Session is entered in or worked out from is typed the same. */
function sameAmountInputs(a: SessionEditDraft, b: SessionEditDraft): boolean {
  const fields = ["date", "publicKwh", "amount", "idle", "band"] as const;
  const details = ["operator", "power", "duration"] as const;
  return fields.every((field) => a[field] === b[field]) && details.every((field) => a.details[field] === b.details[field]);
}

/** A typed field changed. Typing over a prefilled Public kWh drops its hint. */
export function withDraftField(
  draft: SessionEditDraft,
  field: keyof SessionEditDraft & ("p1" | "p2" | "kwh" | "start" | "end" | "publicKwh" | "amount" | "idle" | "price" | "cap" | "loss" | "note"),
  value: string,
): SessionEditDraft {
  return withDraftEdit(draft, { [field]: value, ...(field === "publicKwh" ? { publicKwhFromHome: false } : {}) });
}

/** The draft's Home kWh, or `null` while the Home fields don't add up. */
function homeKwh(draft: SessionEditDraft): number | null {
  const inputs = homeDraftInputs(draft);
  const capLoss = checkModeCapLoss(inputs.mode, draft);
  if (!capLoss.ok) return null;
  // The price doesn't change the kWh.
  const calc = calculateSession(inputs, { price: 1, cap: capLoss.cap, loss: capLoss.loss });
  return calc.ok ? calc.kwh : null;
}

/** What "Uložit" sends to `editSession`. */
export function editSessionInput(draft: SessionEditDraft): EditSessionInput {
  return {
    id: draft.id,
    date: draft.date,
    note: draft.note,
    inputs: draftInputs(draft),
    price: draft.price,
    cap: draft.cap,
    loss: draft.loss,
  };
}
