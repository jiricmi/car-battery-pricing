import type { Car } from "../../core/index.ts";
import { h } from "../../app/dom.ts";

const capacity = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 });

/** "Moje auto (77 kWh)" */
export function carLabel(car: Car): string {
  return `${car.name} (${capacity.format(car.cap)} kWh)`;
}

/** The Car `<select>` of the Zápis form, `selectedId` preselected. */
export function carSelect(cars: readonly Car[], selectedId: string, id: string): HTMLSelectElement {
  const select = h("select", { class: "field__input", id });
  for (const car of cars) {
    select.append(h("option", { value: car.id, selected: car.id === selectedId }, carLabel(car)));
  }
  select.value = selectedId;
  return select;
}
