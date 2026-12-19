import "./mesice/mesice.css";
import { formatCost, formatKwh, formatMonth, listMonths, type MonthSummary } from "../core/index.ts";
import { h } from "../app/dom.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { capitalize } from "./mesice/capitalize.ts";
import { monthDetailPage } from "./mesice/month-detail.ts";

export const mesiceScreen: TabScreen = {
  tab: "mesice",
  label: "Měsíce",
  render: (ctx) => {
    const months = listMonths(ctx.app.doc);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Měsíce"),
      months.length === 0
        ? h("p", { class: "screen__empty" }, "Zatím tu nejsou žádná nabíjení.")
        : h("ul", { class: "month-list" }, ...months.map((month) => monthRow(ctx, month))),
    );
  },
};

function monthRow(ctx: ScreenContext, { month, kwh, total }: MonthSummary): HTMLElement {
  const button = h(
    "button",
    { class: "month-row", type: "button" },
    h("span", { class: "month-row__name" }, capitalize(formatMonth(month))),
    h("span", { class: "month-row__total" }, formatCost(total)),
    h("span", { class: "month-row__kwh" }, formatKwh(kwh)),
  );
  button.addEventListener("click", () => ctx.nav.push(monthDetailPage(month)));
  return h("li", {}, button);
}
