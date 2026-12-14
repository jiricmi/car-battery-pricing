// Invoice price calculator (docs/spec.md §4): derives the Price per kWh from
// the night-tariff items on the supply owner's invoice. Nothing here is stored.
import { round2 } from "./money.ts";
import { parseDecimal } from "./parse.ts";

/** The calculator's fields as typed, each in CZK/MWh. */
export type InvoicePriceInput = {
  /** Silová elektřina NT. */
  energy: string;
  /** Distribuce NT. */
  distribution: string;
  /** Systémové služby. */
  systemServices: string;
  /** Daň z elektřiny. */
  electricityTax: string;
  /** Ostatní. */
  other: string;
  /** "Ceny jsou bez DPH": add 21 % VAT. */
  pricesExcludeVat: boolean;
};

export type InvoicePriceResult = { ok: true; price: number } | { ok: false; error: string };

const VAT = 1.21;

/** Price per kWh (Kč, 2 dp) = round2(Σ items × (VAT ? 1.21 : 1) / 1000). */
export function invoicePrice(input: InvoicePriceInput): InvoicePriceResult {
  const items = [
    input.energy,
    input.distribution,
    input.systemServices,
    input.electricityTax,
    input.other,
  ];
  const filled = items.filter((raw) => raw.trim() !== "");
  if (filled.length === 0) return { ok: false, error: "Vyplňte položky z faktury." };

  let sum = 0;
  for (const raw of filled) {
    const value = parseDecimal(raw);
    if (value === null) return { ok: false, error: "Položky musí být čísla, např. 271,40." };
    if (value < 0) return { ok: false, error: "Položky nemohou být záporné." };
    sum += value;
  }
  return { ok: true, price: round2((sum * (input.pricesExcludeVat ? VAT : 1)) / 1000) };
}
