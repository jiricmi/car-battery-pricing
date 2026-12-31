// How a Session's energy and cost follow from the form (docs/spec.md §4).
// Shared by logging on Zápis and the Session editor: Home passes the mode's
// raw field strings plus what it is priced with (Price per kWh, and the
// capacity and losses for pct mode); Public passes its kWh and
// amount, or what the amount is worked out from (estimate.ts).
import { rejected } from "./command.ts";
import type { PublicDetails, PublicPricing, PublicSession, Session, Settings } from "./doc.ts";
import { checkIdle, estimateBy, pricingFor, type CurrentKind } from "./estimate.ts";
import { round2 } from "./money.ts";
import { decimalPlaces, isBlank, parseDecimal } from "./parse.ts";
import { checkPublicDetails, type PublicDetailsDraft } from "./public-details.ts";

/** A Home Session's active mode and its fields, as typed (decimal comma or dot). */
export type HomeInputs =
  | { mode: "pct"; p1: string; p2: string }
  | { mode: "kwh"; kwh: string }
  | { mode: "meter"; start: string; end: string };

/** A Public Session's fields, as typed. */
export type PublicInputs = {
  kind: "public";
  kwh: string;
  /** The amount paid; "" = work it out from the Price list. */
  amount: string;
  details: PublicDetailsDraft;
  /** Prostoj (Kč); used only when the amount is worked out. */
  idle?: string;
  /** What else picks the Price band: the one the user tapped, and AC or DC from the Receipt. */
  band?: string | null;
  current?: CurrentKind | null;
  /** The Estimate being edited is right (Odhad sedí): it keeps its amount and calculation, without the mark. */
  confirmed?: boolean;
};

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
export function checkKwh(raw: string): { ok: true; kwh: number } | { ok: false; error: string } {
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
      /** CZK, which is the Session cost; 0 = free. */
      amount: number;
      idle: number | null;
      /** What an Estimate was worked out from; `null` = the amount was entered. */
      pricing: PublicPricing | null;
      estimate: boolean;
      /** Place, Operator, Rated power, Duration as stored; not part of the cost. */
      details: PublicDetails;
    }
  | { ok: false; error: string };

/**
 * Validates a Public Session's kWh, amount and details. An entered amount
 * always wins; without one it is worked out from the Price list valid on
 * `date` as an Estimate. `edited` is the Public Session being edited, if any:
 * its Estimate is recalculated by its own terms, its entered amount can't
 * be left out, and a confirmed Estimate keeps its calculation.
 */
export function calculatePublic(
  settings: Settings,
  date: string,
  inputs: PublicInputs,
  edited?: PublicSession,
): PublicCalculation {
  const kwh = checkKwh(inputs.kwh);
  if (!kwh.ok) return kwh;
  const entered = isBlank(inputs.amount) ? null : checkAmount(inputs.amount);
  if (entered && !entered.ok) return entered;
  const checked = checkPublicDetails(inputs.details);
  if (!checked.ok) return checked;
  const { details } = checked;
  if (entered) {
    const entry = { kwh: kwh.kwh, amount: entered.amount, details };
    const settled = edited && isStillConfirmed(edited, date, entry) ? edited : { idle: null, pricing: null };
    return { ok: true, ...entry, idle: settled.idle, pricing: settled.pricing, estimate: false };
  }
  if (edited && !edited.estimate) return rejected("Zadejte zaplacenou částku.");
  const idle = checkIdle(inputs.idle ?? "");
  if (!idle.ok) return idle;
  const priced = publicPricing(settings, date, inputs, details, edited);
  if (!priced.ok) return priced;
  const estimated = estimateBy(priced.pricing, { kwh: kwh.kwh, duration: details.duration, idle: idle.idle });
  if (!estimated.ok) return estimated;
  return { ok: true, kwh: kwh.kwh, ...estimated.estimate, estimate: !(edited && inputs.confirmed), details };
}

/**
 * A confirmed Estimate saved with the same amount and all it was worked out
 * from: only then its calculation still explains the amount.
 */
function isStillConfirmed(
  edited: PublicSession,
  date: string,
  { kwh, amount, details }: { kwh: number; amount: number; details: PublicDetails },
): boolean {
  return (
    !edited.estimate &&
    edited.pricing !== null &&
    edited.amount === amount &&
    edited.kwh === kwh &&
    edited.duration === details.duration &&
    samePick(edited, date, details)
  );
}

/** The Operator, Rated power and date, which pick the Price list and band, are still the edited Session's. */
function samePick(edited: PublicSession, date: string, { operator, power }: Pick<PublicDetails, "operator" | "power">): boolean {
  return edited.date === date && edited.operator === operator && edited.power === power;
}

function checkAmount(raw: string): { ok: true; amount: number } | { ok: false; error: string } {
  const amount = parseDecimal(raw);
  if (amount === null) return rejected("Částka musí být číslo, např. 380.");
  if (amount < 0) return rejected("Částka nemůže být záporná.");
  if (decimalPlaces(raw) > 2) return rejected("Částka může mít nejvýš 2 desetinná místa.");
  return { ok: true, amount };
}

/** What an edited Estimate holds on to while the form still has what picked its Price list and band. */
export type KeptTerms = {
  /** Its own terms, until the Operator, Rated power or date changes; `null` = the Price list valid on the date. */
  pricing: PublicPricing | null;
  /** The band picked back then, which another date alone doesn't undo. */
  band: string | null;
};

export function keptTerms(
  edited: PublicSession | undefined,
  date: string,
  details: Pick<PublicDetails, "operator" | "power">,
): KeptTerms {
  // With the date left out of the comparison.
  if (!edited?.pricing || !samePick(edited, edited.date, details)) return { pricing: null, band: null };
  return { pricing: edited.date === date ? edited.pricing : null, band: edited.pricing.band };
}

/** What an Estimate is worked out from: the terms kept, unless the user picked another band, else the valid Price list. */
function publicPricing(
  settings: Settings,
  date: string,
  { band, current }: PublicInputs,
  { operator, power }: PublicDetails,
  edited: PublicSession | undefined,
): ReturnType<typeof pricingFor> {
  const kept = keptTerms(edited, date, { operator, power });
  const picked = band || kept.band;
  if (kept.pricing && picked === kept.pricing.band) return { ok: true, pricing: kept.pricing };
  return pricingFor(settings, { operator, date, power, band: picked, current });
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
    idle: calc.idle,
    pricing: calc.pricing,
    estimate: calc.estimate,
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
