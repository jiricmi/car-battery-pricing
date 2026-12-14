import { rejected, type Command } from "../command.ts";
import type { Session } from "../doc.ts";
import { pastDateError } from "../dates.ts";
import { checkCapLoss } from "../car-fields.ts";
import { checkPrice } from "../price-field.ts";
import { calculateSession, type SessionInputs } from "../session-calc.ts";

export type EditSessionInput = {
  /** The Session to change. */
  id: string;
  /** "YYYY-MM-DD"; another month's date moves the Session there. */
  date: string;
  carId: string;
  note: string;
  /** The active mode and its fields as typed. */
  inputs: SessionInputs;
  /** "Platilo při zápisu" as typed: the Session's Price per kWh ... */
  price: string;
  /** ... and, used in pct mode only, its capacity and losses. */
  cap: string;
  loss: string;
};

/**
 * Saves the Session editor: recalculates kWh from the form's own price,
 * capacity and losses (never the current Settings or Car) and marks the
 * Session `updated`. `created` stays.
 */
export const editSession: Command<EditSessionInput> = (doc, input, ctx) => {
  const existing = doc.sessions.find((session) => session.id === input.id);
  if (!existing) return rejected("Nabíjení už neexistuje.");

  const dateError = pastDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);
  if (!doc.cars.some((car) => car.id === input.carId)) return rejected("Vyberte auto.");

  const price = checkPrice(input.price);
  if (!price.ok) return price;
  // Capacity and losses only matter in pct mode.
  const capLoss = input.inputs.mode === "pct" ? checkCapLoss(input) : { ok: true as const, cap: 0, loss: 0 };
  if (!capLoss.ok) return capLoss;

  const calc = calculateSession(input.inputs, { price: price.price, cap: capLoss.cap, loss: capLoss.loss });
  if (!calc.ok) return rejected(calc.error);

  const session: Session = {
    id: existing.id,
    date: input.date,
    carId: input.carId,
    kwh: calc.kwh,
    price: calc.price,
    note: input.note.trim(),
    created: existing.created,
    updated: ctx.now.toISOString(),
    ...calc.fields,
  };
  return { ok: true, doc: { ...doc, sessions: doc.sessions.map((s) => (s === existing ? session : s)) } };
};
