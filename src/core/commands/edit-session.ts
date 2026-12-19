import { rejected, type Command } from "../command.ts";
import type { Session } from "../doc.ts";
import { pastDateError } from "../dates.ts";
import { checkModeCapLoss } from "../battery-fields.ts";
import { checkPrice } from "../price-field.ts";
import { calculatePublic, calculateSession, isPublicInputs, type SessionInputs } from "../session-calc.ts";

export type EditSessionInput = {
  /** The Session to change. */
  id: string;
  /** "YYYY-MM-DD"; another month's date moves the Session there. */
  date: string;
  note: string;
  /** Home: the active mode and its fields; Public: kWh, amount and details. As typed. */
  inputs: SessionInputs;
  /** Home only, "Platilo při zápisu" as typed: the Session's Price per kWh ... */
  price: string;
  /** ... and, used in pct mode only, its capacity and losses. */
  cap: string;
  loss: string;
};

/**
 * Saves the Session editor and marks the Session `updated`; `created`
 * stays. Home recalculates kWh from the form's own price, capacity and
 * losses (never the current Settings or Battery); Public takes its kWh and
 * amount as typed.
 */
export const editSession: Command<EditSessionInput> = (doc, input, ctx) => {
  const existing = doc.sessions.find((session) => session.id === input.id);
  if (!existing) return rejected("Nabíjení už neexistuje.");

  const dateError = pastDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const common = {
    id: existing.id,
    date: input.date,
    note: input.note.trim(),
    created: existing.created,
    updated: ctx.now.toISOString(),
  };
  let session: Session;
  if (isPublicInputs(input.inputs)) {
    const calc = calculatePublic(input.inputs);
    if (!calc.ok) return rejected(calc.error);
    session = { ...common, kind: "public", kwh: calc.kwh, amount: calc.amount, ...calc.details };
  } else {
    const price = checkPrice(input.price);
    if (!price.ok) return price;
    const capLoss = checkModeCapLoss(input.inputs.mode, input);
    if (!capLoss.ok) return capLoss;

    const calc = calculateSession(input.inputs, { price: price.price, cap: capLoss.cap, loss: capLoss.loss });
    if (!calc.ok) return rejected(calc.error);
    session = { ...common, kind: "home", kwh: calc.kwh, price: calc.price, ...calc.fields };
  }
  return { ok: true, doc: { ...doc, sessions: doc.sessions.map((s) => (s === existing ? session : s)) } };
};
