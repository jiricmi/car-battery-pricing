// The Car editor's fields as typed, checked into a Car's name/cap/loss
// (docs/spec.md §5.4 validation).
import { rejected } from "./command.ts";
import type { Car, Doc } from "./doc.ts";
import { parseDecimal } from "./parse.ts";

export type CarFieldsInput = {
  /** "Název" as typed. */
  name: string;
  /** "Kapacita (kWh)" as typed, e.g. "52,5". */
  cap: string;
  /** "Ztráty (%)" as typed, e.g. "12". */
  loss: string;
};

export type CheckedCarFields = { ok: true; car: Omit<Car, "id"> } | { ok: false; error: string };

/**
 * Validates the fields against `doc`'s other Cars: the Car with `ownId`
 * (the one being edited) doesn't count as a name clash.
 */
export function checkCarFields(doc: Doc, input: CarFieldsInput, ownId?: string): CheckedCarFields {
  const name = input.name.trim();
  if (name === "") return rejected("Zadejte název auta.");
  const key = nameKey(name);
  if (doc.cars.some((car) => car.id !== ownId && nameKey(car.name) === key)) {
    return rejected("Auto s tímto názvem už existuje.");
  }

  const capLoss = checkCapLoss(input);
  if (!capLoss.ok) return capLoss;
  return { ok: true, car: { name, cap: capLoss.cap, loss: capLoss.loss } };
}

export type CheckedCapLoss = { ok: true; cap: number; loss: number } | { ok: false; error: string };

/**
 * Capacity (1–200 kWh) and losses (0–50 %) as typed: a Car's, or the
 * snapshot of a pct Session in the Session editor.
 */
export function checkCapLoss(input: { cap: string; loss: string }): CheckedCapLoss {
  if (input.cap.trim() === "") return rejected("Zadejte kapacitu baterie.");
  const cap = parseDecimal(input.cap);
  if (cap === null) return rejected("Kapacita musí být číslo, např. 52,5.");
  if (cap < 1 || cap > 200) return rejected("Kapacita musí být od 1 do 200 kWh.");

  if (input.loss.trim() === "") return rejected("Zadejte ztráty při nabíjení.");
  const loss = parseDecimal(input.loss);
  if (loss === null) return rejected("Ztráty musí být číslo, např. 12.");
  if (loss < 0 || loss > 50) return rejected("Ztráty musí být od 0 do 50 %.");

  return { ok: true, cap, loss };
}

/** Car names are unique ignoring case ("Zoe" = "ZOE"). */
function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase("cs-CZ");
}
