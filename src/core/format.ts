// Czech display of numbers (docs/spec.md §2). Rounding goes through the
// core's float-safe rounding first, so display matches the domain rules.
import { roundHalfAwayFromZero } from "./money.ts";

const formatters = new Map<number, Intl.NumberFormat>();

/** `value` with a decimal comma and exactly `decimals` decimals: 4.03 → "4,03". */
export function formatDecimal(value: number, decimals: number): string {
  let formatter = formatters.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat("cs-CZ", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    formatters.set(decimals, formatter);
  }
  return formatter.format(roundHalfAwayFromZero(value, decimals));
}

/** Energy as shown in the UI: "51,74 kWh". */
export function formatKwh(kwh: number): string {
  return `${formatDecimal(kwh, 2)} kWh`;
}

/** A Session cost, 2 decimals: "208,51 Kč". */
export function formatCost(cost: number): string {
  return `${formatDecimal(cost, 2)} Kč`;
}

/** A whole-CZK amount (Month total, Outstanding, Payment): "209 Kč". */
export function formatCzk(amount: number): string {
  return `${formatDecimal(amount, 0)} Kč`;
}

/** Price per kWh as shown in the UI: "4,03 Kč/kWh". */
export function formatPricePerKwh(price: number): string {
  return `${formatDecimal(price, 2)} Kč/kWh`;
}
