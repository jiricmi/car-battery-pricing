import type { Car } from "../../core/index.ts";
import { h } from "../../app/dom.ts";

const capacity = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });

/** "Moje auto (77 kWh)" */
export function carLabel(car: Car): string {
  return `${car.name} (${capacity.format(car.cap)} kWh)`;
}

/** Value of the last option "＋ Přidat auto…" (never a Car ID). */
export const ADD_CAR_OPTION = "add-car";

/**
 * The Car `<select>` of the Zápis form, `selectedId` preselected. With
 * `withAddOption` it ends with "＋ Přidat auto…" (value `ADD_CAR_OPTION`).
 */
export function carSelect(
  cars: readonly Car[],
  selectedId: string,
  id: string,
  withAddOption = false,
): HTMLSelectElement {
  const select = h("select", { class: "field__input", id });
  for (const car of cars) {
    select.append(h("option", { value: car.id, selected: car.id === selectedId }, carLabel(car)));
  }
  if (withAddOption) select.append(h("option", { value: ADD_CAR_OPTION }, "＋ Přidat auto…"));
  select.value = selectedId;
  return select;
}
