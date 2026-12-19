// The Session editor's form state (docs/spec.md §5.3): every field as
// typed, starting from the stored Session. Card 2 "Platilo při zápisu"
// (price, cap, loss; Home only) starts from the Session's own snapshot and
// is never filled from the current Settings; only switching a Session
// without a cap/loss snapshot to pct takes cap/loss from the Battery.
import type { EditSessionInput } from "./commands/edit-session.ts";
import type { Doc, Session, SessionMode } from "./doc.ts";
import { formatTyped } from "./format.ts";
import { draftInputs, type SessionModeDraft } from "./session-draft.ts";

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
  /**
   * "Kapacita a ztráty převzaty z Nastavení" right after cap/loss were
   * taken from the Battery; `null` while they are the Session's own snapshot.
   */
  ratesNote: string | null;
};

/** The editor's starting state for a stored Session, or `null` if it no longer exists. */
export function sessionEditDraft(doc: Doc, sessionId: string): SessionEditDraft | null {
  const session = doc.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return null;
  const common = { id: session.id, date: session.date, note: session.note, ratesNote: null };
  if (session.kind === "public") {
    return {
      ...common,
      kind: "public",
      publicKwh: formatTyped(session.kwh),
      amount: formatTyped(session.amount),
      // No Home side yet; switching kinds is a later step.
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
    mode: session.mode,
    p1: session.mode === "pct" ? formatTyped(session.p1) : "",
    p2: session.mode === "pct" ? formatTyped(session.p2) : "",
    kwh: formatTyped(session.kwh),
    start: session.mode === "meter" ? formatTyped(session.start) : "",
    end: session.mode === "meter" ? formatTyped(session.end) : "",
    price: formatTyped(session.price),
    ...snapshotRates(session),
  };
}

/** The Session's cap/loss snapshot as typed; empty outside pct mode. */
function snapshotRates(session: Session): { cap: string; loss: string } {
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
  if (mode !== "pct" || draft.cap.trim() !== "" || draft.loss.trim() !== "") return switched;
  const { battery } = doc.settings;
  return {
    ...switched,
    cap: formatTyped(battery.cap),
    loss: formatTyped(battery.loss),
    ratesNote: "Kapacita a ztráty převzaty z Nastavení",
  };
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
