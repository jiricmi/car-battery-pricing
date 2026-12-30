// How a Session's energy and cost follow from the form (docs/spec.md §4).
// Shared by logging on Zápis and the Session editor: Home passes the mode's
// raw field strings plus what it is priced with (Price per kWh, and the
// capacity and losses for pct mode); Public passes its kWh and amount.
import { rejected } from "./command.ts";
import type { PublicDetails, PublicSession, Session, Settings } from "./doc.ts";
import { round2 } from "./money.ts";
import { decimalPlaces, isBlank, parseDecimal } from "./parse.ts";
import { checkPublicDetails, type PublicDetailsDraft } from "./public-details.ts";

/** A Home Session's active mode and its fields, as typed (decimal comma or dot). */
export type HomeInputs =
  | { mode: "pct"; p1: string; p2: string }
  | { mode: "kwh"; kwh: string }
  | { mode: "meter"; start: string; end: string };

/** A Public Session's fields, as typed: the kWh charged, the amount paid and its optional details. */
export type PublicInputs = { kind: "public"; kwh: string; amount: string; details: PublicDetailsDraft };

/** The fields of either kind of Session, as typed. */
export type SessionInputs = HomeInputs | PublicInputs;

export function isPublicInputs(inputs: SessionInputs): inputs is PublicInputs {
  return "kind" in inputs;
}

/** What the Session is priced and (in pct mode) converted with. */
export type PricingSnapshot = {
  /** Price per kWh; `null` while it isn't set, which blocks logging. */
  price: number | null;
  /** Usable battery capacity, kWh (pct mode only). */
  cap: number;
  /** Charging losses, % (pct mode only). */
  loss: number;
};

/** What a Home Session logged now is priced and converted with: the current Price per kWh and Battery. */
export function currentSnapshot({ price, battery }: Settings): PricingSnapshot {
  return { price, cap: battery.cap, loss: battery.loss };
}

/** The mode-specific part of a Session, including the pct snapshot. */
export type SessionModeFields =
  | { mode: "pct"; p1: number; p2: number; cap: number; loss: number }
  | { mode: "kwh" }
  | { mode: "meter"; start: number; end: number };

export type SessionCalculation =
  | {
      ok: true;
      /** Rounded to 2 dp, as stored. */
      kwh: number;
      price: number;
      /** kwh × price, unrounded (round only for display). */
      cost: number;
      fields: SessionModeFields;
    }
  /**
   * `error` is Czech and user-facing. `kwh` is set when only the price is
   * missing, so a preview can still show the energy.
   */
  | { ok: false; error: string; kwh?: number };

/** Validates a Home Session's mode inputs and works out kWh and cost. */
export function calculateSession(inputs: HomeInputs, snapshot: PricingSnapshot): SessionCalculation {
  const energy = calculateEnergy(inputs, snapshot);
  if (!energy.ok) return energy;
  if (snapshot.price === null) return { ok: false, error: PRICE_NOT_SET, kwh: energy.kwh };
  return { ...energy, price: snapshot.price, cost: energy.kwh * snapshot.price };
}

/** Shown wherever logging is blocked because the price isn't set. */
export const PRICE_NOT_SET = "Nejdřív nastavte cenu za kWh";

type Energy = { ok: true; kwh: number; fields: SessionModeFields } | { ok: false; error: string };

function calculateEnergy(inputs: HomeInputs, snapshot: PricingSnapshot): Energy {
  switch (inputs.mode) {
    case "pct": {
      if (isBlank(inputs.p1) || isBlank(inputs.p2)) return rejected("Zadejte procenta baterie před i po nabití.");
      const p1 = parseDecimal(inputs.p1);
      const p2 = parseDecimal(inputs.p2);
      if (p1 === null || p2 === null) return rejected("Procenta musí být číslo, např. 20.");
      if (p1 < 0 || p2 > 100) return rejected("Procenta musí být od 0 do 100.");
      if (p2 <= p1) return rejected("Konečná procenta musí být větší než počáteční.");
      const kwh = round2(((p2 - p1) / 100) * snapshot.cap * (1 + snapshot.loss / 100));
      return { ok: true, kwh, fields: { mode: "pct", p1, p2, cap: snapshot.cap, loss: snapshot.loss } };
    }
    case "kwh": {
      const kwh = checkKwh(inputs.kwh);
      return kwh.ok ? { ok: true, kwh: kwh.kwh, fields: { mode: "kwh" } } : kwh;
    }
    case "meter": {
      if (isBlank(inputs.start) || isBlank(inputs.end)) return rejected("Zadejte stav elektroměru od i do.");
      const start = parseDecimal(inputs.start);
      const end = parseDecimal(inputs.end);
      if (start === null || end === null) return rejected("Stav elektroměru musí být číslo, např. 1250,5.");
      if (start < 0) return rejected("Stav elektroměru nemůže být záporný.");
      if (end <= start) return rejected("Stav „do“ musí být větší než stav „od“.");
      return { ok: true, kwh: round2(end - start), fields: { mode: "meter", start, end } };
    }
  }
}

/** kWh as typed (Odečet, Public): required, rounded to 2 dp, more than 0. */
function checkKwh(raw: string): { ok: true; kwh: number } | { ok: false; error: string } {
  if (isBlank(raw)) return rejected("Zadejte množství v kWh.");
  const entered = parseDecimal(raw);
  if (entered === null) return rejected("Množství musí být číslo, např. 12,5.");
  const kwh = round2(entered);
  if (kwh <= 0) return rejected("Množství musí být větší než 0 kWh.");
  return { ok: true, kwh };
}

export type PublicCalculation =
  | {
      ok: true;
      /** Rounded to 2 dp, as stored. */
      kwh: number;
      /** CZK from the receipt, which is the Session cost; 0 = free. */
      amount: number;
      /** Place, Operator, Rated power, Duration as stored; not part of the cost. */
      details: PublicDetails;
    }
  | { ok: false; error: string };

/** Validates a Public Session's kWh, amount and details. */
export function calculatePublic(inputs: PublicInputs): PublicCalculation {
  const kwh = checkKwh(inputs.kwh);
  if (!kwh.ok) return kwh;
  if (isBlank(inputs.amount)) return rejected("Zadejte zaplacenou částku.");
  const amount = parseDecimal(inputs.amount);
  if (amount === null) return rejected("Částka musí být číslo, např. 380.");
  if (amount < 0) return rejected("Částka nemůže být záporná.");
  if (decimalPlaces(inputs.amount) > 2) return rejected("Částka může mít nejvýš 2 desetinná místa.");
  const details = checkPublicDetails(inputs.details);
  if (!details.ok) return details;
  return { ok: true, kwh: kwh.kwh, amount, details: details.details };
}

/** The Public Session to store: what every Session has, and a valid calculation's kWh, amount and details. */
export function publicSession(
  common: Pick<PublicSession, "id" | "date" | "note" | "created" | "updated">,
  calc: Extract<PublicCalculation, { ok: true }>,
): PublicSession {
  return {
    ...common,
    kind: "public",
    kwh: calc.kwh,
    amount: calc.amount,
    ...calc.details,
    // The amount is always an entered one so far.
    idle: null,
    pricing: null,
    estimate: false,
  };
}

/**
 * Cost of a stored Session in CZK, unrounded: Home = its 2 dp kWh × its
 * price snapshot, Public = the amount paid.
 */
export function sessionCost(session: Session): number {
  return session.kind === "public" ? session.amount : session.kwh * session.price;
}

/** Effective price of a Public Session, amount / kWh (display only); `null` when free. */
export function effectivePrice(kwh: number, amount: number): number | null {
  return amount === 0 ? null : amount / kwh;
}
