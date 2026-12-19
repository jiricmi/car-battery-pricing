// A month's Home / Public split as shown in Měsíce and the month detail
// (docs/spec.md §5.2): a split bar by Kč and a Doma / Veřejně table.
import { formatCost, formatKwh, SESSION_KINDS, type MonthSums } from "../../core/index.ts";
import { h } from "../../app/dom.ts";

/** Home / Public proportion by Kč; grey and empty for a month without Sessions. */
export function splitBar(sums: MonthSums): HTMLElement {
  if (sums.kwh === 0) return h("span", { class: "split-bar", "aria-hidden": "true" });
  // Only free Public Sessions cost nothing, so a month at 0 Kč is all Public.
  const home = sums.total > 0 ? (sums.home.cost / sums.total) * 100 : 0;
  return h(
    "span",
    { class: "split-bar", "aria-hidden": "true" },
    part("split-bar__home", home),
    part("split-bar__public", 100 - home),
  );
}

/** Width set through CSSOM: the CSP (default-src 'self') blocks inline `style` attributes. */
function part(className: string, percent: number): HTMLElement {
  const span = h("span", { class: className });
  span.style.width = `${percent}%`;
  return span;
}

/**
 * `Doma | kWh | Kč`, `Veřejně | kWh | Kč`, both rows always (0,00 for a
 * kind without Sessions). Spans in a grid, so it can sit inside a button.
 */
export function kindTable(sums: MonthSums): HTMLElement {
  return h(
    "span",
    { class: "kind-table" },
    ...SESSION_KINDS.flatMap(({ kind, label }) => [
      h("span", { class: "kind-table__label" }, h("span", { class: `kind-dot kind-dot--${kind}` }), label),
      h("span", { class: "kind-table__kwh" }, formatKwh(sums[kind].kwh)),
      h("span", { class: "kind-table__cost" }, formatCost(sums[kind].cost)),
    ]),
  );
}
