// How a Session's energy and cost follow from the form (docs/spec.md §4).
// Shared by logging on Zápis and the Session editor: both pass the mode's
// raw field strings plus the rates that apply (Price per kWh, and the
// capacity and losses for pct mode).
import type { Session } from "./doc.ts";
import { round2 } from "./money.ts";
import { parseDecimal } from "./parse.ts";

/** The active mode's fields, as typed (decimal comma or dot). */
export type SessionInputs =
  | { mode: "pct"; p1: string; p2: string }
  | { mode: "kwh"; kwh: string }
  | { mode: "meter"; start: string; end: string };

/** What the Session is priced and (in pct mode) converted with. */
export type SessionRates = {
  /** Price per kWh; `null` while it isn't set, which blocks logging. */
  price: number | null;
  /** Usable battery capacity, kWh (pct mode only). */
  cap: number;
  /** Charging losses, % (pct mode only). */
  loss: number;
};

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

/** Validates the mode's inputs and works out kWh and cost. */
export function calculateSession(inputs: SessionInputs, rates: SessionRates): SessionCalculation {
  const energy = calculateEnergy(inputs, rates);
  if (!energy.ok) return energy;
  if (rates.price === null) return { ok: false, error: PRICE_NOT_SET, kwh: energy.kwh };
  return { ...energy, price: rates.price, cost: energy.kwh * rates.price };
}

/** Shown wherever logging is blocked because the price isn't set. */
export const PRICE_NOT_SET = "Nejdřív nastavte cenu za kWh";

type Energy = { ok: true; kwh: number; fields: SessionModeFields } | { ok: false; error: string };

function calculateEnergy(inputs: SessionInputs, rates: SessionRates): Energy {
  switch (inputs.mode) {
    case "pct": {
      if (isBlank(inputs.p1) || isBlank(inputs.p2)) return invalid("Zadejte procenta baterie před i po nabití.");
      const p1 = parseDecimal(inputs.p1);
      const p2 = parseDecimal(inputs.p2);
      if (p1 === null || p2 === null) return invalid("Procenta musí být číslo, např. 20.");
      if (p1 < 0 || p2 > 100) return invalid("Procenta musí být od 0 do 100.");
      if (p2 <= p1) return invalid("Konečná procenta musí být větší než počáteční.");
      const kwh = round2(((p2 - p1) / 100) * rates.cap * (1 + rates.loss / 100));
      return { ok: true, kwh, fields: { mode: "pct", p1, p2, cap: rates.cap, loss: rates.loss } };
    }
    case "kwh": {
      if (isBlank(inputs.kwh)) return invalid("Zadejte množství v kWh.");
      const entered = parseDecimal(inputs.kwh);
      if (entered === null) return invalid("Množství musí být číslo, např. 12,5.");
      const kwh = round2(entered);
      if (kwh <= 0) return invalid("Množství musí být větší než 0 kWh.");
      return { ok: true, kwh, fields: { mode: "kwh" } };
    }
    case "meter": {
      if (isBlank(inputs.start) || isBlank(inputs.end)) return invalid("Zadejte stav elektroměru od i do.");
      const start = parseDecimal(inputs.start);
      const end = parseDecimal(inputs.end);
      if (start === null || end === null) return invalid("Stav elektroměru musí být číslo, např. 1250,5.");
      if (start < 0) return invalid("Stav elektroměru nemůže být záporný.");
      if (end <= start) return invalid("Stav „do“ musí být větší než stav „od“.");
      return { ok: true, kwh: round2(end - start), fields: { mode: "meter", start, end } };
    }
  }
}

function invalid(error: string): Energy {
  return { ok: false, error };
}

function isBlank(raw: string): boolean {
  return raw.trim() === "";
}

/** Cost of a stored Session in CZK, unrounded: its 2 dp kWh × its price snapshot. */
export function sessionCost(session: Session): number {
  return session.kwh * session.price;
}
