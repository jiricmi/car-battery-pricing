// Czech display of a Price list: its name, its Price bands' terms and when it
// is valid (docs/spec.md §5.1, §5.5).
import type { PriceList } from "./doc.ts";
import { formatDay, formatPriceListPrice } from "./format.ts";
import type { Terms } from "./price-lists.ts";

/** "PRE START" */
export function priceListName({ operator, plan }: Pick<PriceList, "operator" | "plan">): string {
  return `${operator} ${plan}`;
}

/** "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min" */
export function bandTerms(terms: Terms): string {
  return `${bandPrice(terms)} · ${minuteTerms(terms)}`;
}

/** "14 Kč/kWh" */
export function bandPrice({ pricePerKwh }: Pick<Terms, "pricePerKwh">): string {
  return `${formatPriceListPrice(pricePerKwh)} Kč/kWh`;
}

/** "30 min zdarma, pak 2 Kč/min" */
export function minuteTerms({ freeMinutes, feePerMinute }: Omit<Terms, "pricePerKwh">): string {
  if (feePerMinute === 0) return "poplatek za minuty neuvádí";
  const fee = `${formatPriceListPrice(feePerMinute)} Kč/min`;
  return freeMinutes === 0 ? fee : `${freeMinutes} min zdarma, pak ${fee}`;
}

/** "platí od 1. 12. 2025", "platí 1. 11. 2026 – 31. 12. 2026", "bez uvedeného data". */
export function validity({ validFrom, validTo }: PriceList): string {
  if (validFrom === null) return validTo === null ? "bez uvedeného data" : `platí do ${formatDay(validTo)}`;
  return validTo === null ? `platí od ${formatDay(validFrom)}` : `platí ${formatDay(validFrom)} – ${formatDay(validTo)}`;
}
