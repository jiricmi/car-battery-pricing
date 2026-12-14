// The Session editor's form state (docs/spec.md §5.3): every field as
// typed, starting from the stored Session. Card 2 "Platilo při zápisu"
// (price, cap, loss) starts from the Session's own snapshot and is never
// filled from the current Settings; only changing the Car, or switching a
// Session without a cap/loss snapshot to pct, takes cap/loss from a Car.
import type { EditSessionInput } from "./commands/edit-session.ts";
import type { Doc, Session, SessionMode } from "./doc.ts";
import type { SessionInputs } from "./session-calc.ts";

export type SessionEditDraft = {
  /** The Session being edited. */
  id: string;
  /** "YYYY-MM-DD". */
  date: string;
  carId: string;
  note: string;
  mode: SessionMode;
  /** The inputs of all modes as typed; only the active mode's are used. */
  p1: string;
  p2: string;
  kwh: string;
  start: string;
  end: string;
  /** Card 2 "Platilo při zápisu", as typed. cap/loss apply to pct mode only. */
  price: string;
  cap: string;
  loss: string;
  /**
   * "Kapacita a ztráty převzaty z auta X" right after cap/loss were taken
   * from a Car; `null` while they are the Session's own snapshot.
   */
  ratesNote: string | null;
};

/** The editor's starting state for a stored Session, or `null` if it no longer exists. */
export function sessionEditDraft(doc: Doc, sessionId: string): SessionEditDraft | null {
  const session = doc.sessions.find((candidate) => candidate.id === sessionId);
  if (!session) return null;
  return {
    id: session.id,
    date: session.date,
    carId: session.carId,
    note: session.note,
    mode: session.mode,
    p1: session.mode === "pct" ? typed(session.p1) : "",
    p2: session.mode === "pct" ? typed(session.p2) : "",
    kwh: typed(session.kwh),
    start: session.mode === "meter" ? typed(session.start) : "",
    end: session.mode === "meter" ? typed(session.end) : "",
    price: typed(session.price),
    ...snapshotRates(session),
    ratesNote: null,
  };
}

/** The Session's cap/loss snapshot as typed; empty outside pct mode. */
function snapshotRates(session: Session): { cap: string; loss: string } {
  return session.mode === "pct" ? { cap: typed(session.cap), loss: typed(session.loss) } : { cap: "", loss: "" };
}

/** Selecting another Car: takes its cap/loss (with the note), leaves the price alone. */
export function withDraftCar(doc: Doc, draft: SessionEditDraft, carId: string): SessionEditDraft {
  if (carId === draft.carId) return draft;
  return { ...draft, carId, ...ratesFromCar(doc, carId) };
}

/**
 * Switching the mode. Switching to pct without a cap/loss in the draft
 * (a Session logged in another mode) takes them from the selected Car.
 */
export function withDraftMode(doc: Doc, draft: SessionEditDraft, mode: SessionMode): SessionEditDraft {
  const switched = { ...draft, mode };
  if (mode !== "pct" || draft.cap.trim() !== "" || draft.loss.trim() !== "") return switched;
  return { ...switched, ...ratesFromCar(doc, draft.carId) };
}

function ratesFromCar(doc: Doc, carId: string): Partial<Pick<SessionEditDraft, "cap" | "loss" | "ratesNote">> {
  const car = doc.cars.find((candidate) => candidate.id === carId);
  if (!car) return {};
  return { cap: typed(car.cap), loss: typed(car.loss), ratesNote: `Kapacita a ztráty převzaty z auta ${car.name}` };
}

/** What "Uložit" sends to `editSession`. */
export function editSessionInput(draft: SessionEditDraft): EditSessionInput {
  return {
    id: draft.id,
    date: draft.date,
    carId: draft.carId,
    note: draft.note,
    inputs: draftInputs(draft),
    price: draft.price,
    cap: draft.cap,
    loss: draft.loss,
  };
}

function draftInputs(draft: SessionEditDraft): SessionInputs {
  switch (draft.mode) {
    case "pct":
      return { mode: "pct", p1: draft.p1, p2: draft.p2 };
    case "kwh":
      return { mode: "kwh", kwh: draft.kwh };
    case "meter":
      return { mode: "meter", start: draft.start, end: draft.end };
  }
}

/** A stored number as it is typed into a field: 4.03 → "4,03". */
function typed(value: number): string {
  return String(value).replace(".", ",");
}
