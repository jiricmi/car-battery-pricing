import { formatKwh, formatUpTo2Decimals, type Car, type CarUsage } from "../../core/index.ts";

/** "77 kWh · 12 %" */
export function formatCarSpec(car: Car): string {
  return `${formatUpTo2Decimals(car.cap)} kWh · ${formatUpTo2Decimals(car.loss)} %`;
}

/** "3 nabíjení · 120,50 kWh" */
export function formatUsage(usage: CarUsage): string {
  return `${usage.sessions} nabíjení · ${formatKwh(usage.kwh)}`;
}
