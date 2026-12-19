import "./mesice/mesice.css";
import { formatCost, formatKwh, formatMonth, listMonths, type MonthSummary } from "../core/index.ts";
import { h } from "../app/dom.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { capitalize } from "./mesice/capitalize.ts";
import { monthDetailPage } from "./mesice/month-detail.ts";
import { kindTable, splitBar } from "./mesice/month-sums-view.ts";

export const mesiceScreen: TabScreen = {
  tab: "mesice",
  label: "Měsíce",
  render: (ctx) => {
    const { current, others } = listMonths(ctx.app.doc, ctx.app.context().now);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Měsíce"),
      currentMonthCard(ctx, current),
      others.length > 0 ? h("ul", { class: "month-list" }, ...others.map((month) => monthRow(ctx, month))) : null,
    );
  },
};

/** The current month as the big card on top, shown even without Sessions. */
function currentMonthCard(ctx: ScreenContext, month: MonthSummary): HTMLElement {
  const card = h(
    "button",
    { class: "card current-month", type: "button" },
    h("span", { class: "current-month__label" }, `${capitalize(formatMonth(month.month))} · tento měsíc`),
    h("span", { class: "current-month__total" }, formatCost(month.total)),
    h("span", { class: "current-month__kwh" }, formatKwh(month.kwh)),
    splitBar(month),
    // Every Session has kWh > 0, so 0 kWh means no Sessions yet.
    month.kwh === 0
      ? h("span", { class: "current-month__empty" }, "Zatím žádné nabíjení.")
      : kindTable(month),
  );
  card.addEventListener("click", () => ctx.nav.push(monthDetailPage(month.month)));
  return card;
}

/** Another month: name, kWh and Month total, split bar, Doma / Veřejně table. */
function monthRow(ctx: ScreenContext, month: MonthSummary): HTMLElement {
  const button = h(
    "button",
    { class: "month-row", type: "button" },
    h("span", { class: "month-row__name" }, capitalize(formatMonth(month.month))),
    h(
      "span",
      { class: "month-row__sum" },
      h("span", { class: "month-row__kwh" }, formatKwh(month.kwh)),
      h("span", { class: "month-row__total" }, formatCost(month.total)),
    ),
    splitBar(month),
    kindTable(month),
  );
  button.addEventListener("click", () => ctx.nav.push(monthDetailPage(month.month)));
  return h("li", {}, button);
}
