import type { Command } from "../command.ts";
import { checkPrice } from "../price-field.ts";

export type SetPriceInput = {
  /** The "Cena za kWh" field as typed, e.g. "4,03". */
  price: string;
};

/** Sets the Price per kWh used by new Sessions; existing Sessions keep their snapshot. */
export const setPrice: Command<SetPriceInput> = (doc, input) => {
  const checked = checkPrice(input.price);
  if (!checked.ok) return checked;
  return { ok: true, doc: { ...doc, settings: { ...doc.settings, price: checked.price } } };
};
