import { formatKwh, type Car, type CarUsage } from "../../core/index.ts";

const upTo2 = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });

/** "77 kWh · 12 %" */
export function formatCarSpec(car: Car): string {
  return `${upTo2.format(car.cap)} kWh · ${upTo2.format(car.loss)} %`;
}

/** "3 nabíjení · 120,50 kWh" */
export function formatUsage(usage: CarUsage): string {
  return `${usage.sessions} nabíjení · ${formatKwh(usage.kwh)}`;
}
