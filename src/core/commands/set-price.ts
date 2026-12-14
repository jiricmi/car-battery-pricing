import { rejected, type Command } from "../command.ts";
import { decimalPlaces, parseDecimal } from "../parse.ts";

export type SetPriceInput = {
  /** The "Cena za kWh" field as typed, e.g. "4,03". */
  price: string;
};

/** Sets the Price per kWh used by new Sessions; existing Sessions keep their snapshot. */
export const setPrice: Command<SetPriceInput> = (doc, input) => {
  if (input.price.trim() === "") return rejected("Zadejte cenu za kWh.");
  const price = parseDecimal(input.price);
  if (price === null) return rejected("Cena musí být číslo, např. 4,03.");
  if (price <= 0) return rejected("Cena musí být větší než 0.");
  if (decimalPlaces(input.price) > 2) return rejected("Cena může mít nejvýš 2 desetinná místa.");

  return { ok: true, doc: { ...doc, settings: { ...doc.settings, price } } };
};
