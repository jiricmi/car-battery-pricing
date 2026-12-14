import { rejected, type Command } from "../command.ts";
import type { Session } from "../doc.ts";
import { sessionDateError } from "../months.ts";
import { decimalPlaces, parseDecimal } from "../parse.ts";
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

type Rates = { ok: true; price: number; cap: number; loss: number } | { ok: false; error: string };

/**
 * Saves the Session editor: recalculates kWh from the form's own price,
 * capacity and losses (never the current Settings or Car) and marks the
 * Session `updated`. `created` stays.
 */
export const editSession: Command<EditSessionInput> = (doc, input, ctx) => {
  const existing = doc.sessions.find((session) => session.id === input.id);
  if (!existing) return rejected("Nabíjení už neexistuje.");

  const dateError = sessionDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);
  if (!doc.cars.some((car) => car.id === input.carId)) return rejected("Vyberte auto.");

  const rates = checkRates(input, input.inputs.mode === "pct");
  if (!rates.ok) return rejected(rates.error);

  const calc = calculateSession(input.inputs, rates);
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

function checkRates(input: EditSessionInput, withCapLoss: boolean): Rates {
  if (input.price.trim() === "") return invalid("Zadejte cenu za kWh.");
  const price = parseDecimal(input.price);
  if (price === null) return invalid("Cena musí být číslo, např. 4,03.");
  if (price <= 0) return invalid("Cena musí být větší než 0.");
  if (decimalPlaces(input.price) > 2) return invalid("Cena může mít nejvýš 2 desetinná místa.");
  if (!withCapLoss) return { ok: true, price, cap: 0, loss: 0 };

  if (input.cap.trim() === "") return invalid("Zadejte kapacitu baterie.");
  const cap = parseDecimal(input.cap);
  if (cap === null) return invalid("Kapacita musí být číslo, např. 52,5.");
  if (cap < 1 || cap > 200) return invalid("Kapacita musí být od 1 do 200 kWh.");

  if (input.loss.trim() === "") return invalid("Zadejte ztráty při nabíjení.");
  const loss = parseDecimal(input.loss);
  if (loss === null) return invalid("Ztráty musí být číslo, např. 12.");
  if (loss < 0 || loss > 50) return invalid("Ztráty musí být od 0 do 50 %.");

  return { ok: true, price, cap, loss };
}

function invalid(error: string): Rates {
  return { ok: false, error };
}
