// A month's sums as shown in Měsíce and the month detail (docs/spec.md §5.2).
import { formatCost, formatKwh, monthSplit, SESSION_KINDS, type MonthSums } from "../../core/index.ts";
import { amount } from "../../app/amount.ts";
import { cellBar } from "../../app/cell-bar.ts";
import { h } from "../../app/dom.ts";
import { icon } from "../../app/icon.ts";
import { KIND_ICONS } from "../session-switches.ts";

/**
 * The large summary: title, Month total, kWh, cell bar, Doma and Veřejně side
 * by side; without Sessions `emptyText` in place of the two. Spans, so it can
 * sit inside a button.
 */
export function monthSummary(title: string, sums: MonthSums, emptyText: string): HTMLElement {
  return h(
    "span",
    { class: "month-summary" },
    h("span", { class: "month-summary__title" }, title),
    amount(formatCost(sums.total)),
    h("span", { class: "month-summary__kwh" }, formatKwh(sums.kwh)),
    splitBar(sums, 30),
    sums.kwh === 0
      ? h("span", { class: "month-summary__empty" }, emptyText)
      : h(
          "span",
          { class: "month-summary__kinds" },
          ...SESSION_KINDS.map(({ kind, label }) =>
            h(
              "span",
              { class: "month-kind" },
              h("span", { class: `month-kind__label kind-label--${kind}` }, icon(KIND_ICONS[kind], 20), label),
              amount(formatCost(sums[kind].cost)),
              h("span", { class: "month-kind__kwh" }, formatKwh(sums[kind].kwh)),
            ),
          ),
        ),
  );
}

/** The Home / Public split by Kč, 14 cells in a tile; unlit without Sessions. */
export function splitBar(sums: MonthSums, cells: 30 | 14): HTMLElement {
  const bar = cellBar(cells);
  bar.show(monthSplit(sums));
  return bar.element;
}
