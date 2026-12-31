// Czech display of numbers and days (docs/spec.md §2). Rounding goes through the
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

/** Money (Session cost, Month total), 2 decimals: "208,51 Kč". */
export function formatCost(cost: number): string {
  return `${formatDecimal(cost, 2)} Kč`;
}

/** An amount that is an Estimate: "≈ 545,60 Kč". */
export function formatEstimate(amount: number): string {
  return `≈ ${formatCost(amount)}`;
}

/** Price per kWh as shown in the UI: "4,03 Kč/kWh". */
export function formatPricePerKwh(price: number): string {
  return `${formatDecimal(price, 2)} Kč/kWh`;
}

/**
 * A stored number as it is typed into a field (and shown that way, e.g. a
 * meter reading): no grouping, no padding: 1250.5 → "1250,5".
 */
export function formatTyped(value: number): string {
  return String(value).replace(".", ",");
}

const upTo2 = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });

/** At most 2 decimals, no trailing zeros, e.g. a Battery capacity: 52.5 → "52,5", 77 → "77". */
export function formatUpTo2Decimals(value: number): string {
  return upTo2.format(roundHalfAwayFromZero(value, 2));
}

/** A Rated power, no trailing zeros: "150 kW", "7,4 kW". */
export function formatPower(kw: number): string {
  return `${formatUpTo2Decimals(kw)} kW`;
}

/** A Price list's price or fee, decimals only when it has some: 14 → "14", 0.5 → "0,50". */
export function formatPriceListPrice(price: number): string {
  return formatDecimal(price, Number.isInteger(price) ? 0 : 2);
}

/** "2026-12-05" → "5. 12. 2026". */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-");
  return `${Number(day)}. ${Number(month)}. ${year}`;
}

const dateTime = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeStyle: "short" });

/** A local date and time: "30. 11. 2026 14:05". */
export function formatDateTime(date: Date): string {
  return dateTime.format(date);
}
