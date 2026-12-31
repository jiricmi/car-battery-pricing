import type { Command } from "../command.ts";
import { checkCap, checkCapLoss, checkLoss } from "../battery-fields.ts";
import type { Doc } from "../doc.ts";
import { formatDecimal, formatPricePerKwh, formatUpTo2Decimals } from "../format.ts";
import { checkPrice } from "../price-field.ts";

/** Nastavení's "Nabíjení doma" card as typed. */
export type SaveHomeChargingInput = {
  /** "Cena za kWh", e.g. "4,03". */
  price: string;
  /** "Kapacita baterie (kWh)", e.g. "77". */
  cap: string;
  /** "Ztráty při nabíjení (%)", e.g. "12". */
  loss: string;
};

/**
 * Saves the Price per kWh and the Battery together; a valid price is
 * required even when only the Battery changes. Only new Sessions use them:
 * logged Sessions keep their own snapshots.
 */
export const saveHomeCharging: Command<SaveHomeChargingInput> = (doc, input) => {
  const price = checkPrice(input.price);
  if (!price.ok) return price;
  const battery = checkCapLoss(input);
  if (!battery.ok) return battery;
  return {
    ok: true,
    doc: { ...doc, settings: { ...doc.settings, price: price.price, battery: { cap: battery.cap, loss: battery.loss } } },
  };
};

/** Which fields `saveHomeCharging` rejects, not only the first one its error names. */
export function invalidHomeCharging(input: SaveHomeChargingInput): (keyof SaveHomeChargingInput)[] {
  const checks = { price: checkPrice(input.price), cap: checkCap(input.cap), loss: checkLoss(input.loss) };
  return (["price", "cap", "loss"] as const).filter((key) => !checks[key].ok);
}

/**
 * The toast after saving: what changed between `before` and `after`,
 * "Uloženo: cena 4,03 → 4,20 Kč/kWh, ztráty 12 → 10 %", or "Beze změny".
 */
export function homeChargingToast(before: Doc, after: Doc): string {
  const was = before.settings;
  const now = after.settings;
  const changes: string[] = [];
  if (was.price !== now.price && now.price !== null) {
    changes.push(`cena ${was.price === null ? "–" : formatDecimal(was.price, 2)} → ${formatPricePerKwh(now.price)}`);
  }
  if (was.battery.cap !== now.battery.cap) {
    changes.push(`kapacita ${formatUpTo2Decimals(was.battery.cap)} → ${formatUpTo2Decimals(now.battery.cap)} kWh`);
  }
  if (was.battery.loss !== now.battery.loss) {
    changes.push(`ztráty ${formatUpTo2Decimals(was.battery.loss)} → ${formatUpTo2Decimals(now.battery.loss)} %`);
  }
  return changes.length > 0 ? `Uloženo: ${changes.join(", ")}` : "Beze změny";
}
