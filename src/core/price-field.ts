// The "Cena za kWh" field as typed, checked into a Price per kWh
// (docs/spec.md §5.5 validation). Shared by Nastavení and the Session editor.
import { rejected } from "./command.ts";
import { decimalPlaces, parseDecimal } from "./parse.ts";

export type CheckedPrice = { ok: true; price: number } | { ok: false; error: string };

/** A positive price with at most 2 decimals, e.g. "4,03". */
export function checkPrice(raw: string): CheckedPrice {
  if (raw.trim() === "") return rejected("Zadejte cenu za kWh.");
  const price = parseDecimal(raw);
  if (price === null) return rejected("Cena musí být číslo, např. 4,03.");
  if (price <= 0) return rejected("Cena musí být větší než 0.");
  if (decimalPlaces(raw) > 2) return rejected("Cena může mít nejvýš 2 desetinná místa.");
  return { ok: true, price };
}
