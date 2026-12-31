import "./mesice/mesice.css";
import { formatCost, formatKwh, formatMonthTitle, listMonths, SESSION_KINDS, type MonthSummary } from "../core/index.ts";
import { amount } from "../app/amount.ts";
import { h } from "../app/dom.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { monthDetailPage } from "./mesice/month-detail.ts";
import { monthSummary, splitBar } from "./mesice/month-sums-view.ts";

export const mesiceScreen: TabScreen = {
  tab: "mesice",
  label: "Měsíce",
  icon: "calendar-days",
  render: (ctx) => {
    const { current, others } = listMonths(ctx.app.doc, ctx.app.context().now);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Měsíce"),
      currentMonth(ctx, current),
      others.length > 0 ? h("ul", { class: "month-tiles" }, ...others.map((month) => monthTile(ctx, month))) : null,
    );
  },
};

/** The current month large on top, shown even without Sessions. */
function currentMonth(ctx: ScreenContext, month: MonthSummary): HTMLElement {
  const button = h(
    "button",
    { class: "current-month", type: "button" },
    monthSummary(`${formatMonthTitle(month.month)} · tento měsíc`, month, "Zatím žádné nabíjení."),
  );
  button.addEventListener("click", () => ctx.nav.push(monthDetailPage(month.month)));
  return button;
}

/** Another month: name, Month total, kWh, cell bar, a line each for Doma and Veřejně. */
function monthTile(ctx: ScreenContext, month: MonthSummary): HTMLElement {
  const button = h(
    "button",
    { class: "month-tile", type: "button" },
    h("span", { class: "month-tile__name" }, formatMonthTitle(month.month)),
    amount(formatCost(month.total)),
    h("span", { class: "month-tile__kwh" }, formatKwh(month.kwh)),
    splitBar(month, 14),
    ...SESSION_KINDS.map(({ kind, label }) =>
      h(
        "span",
        { class: "month-tile__kind" },
        h("span", { class: `kind-label--${kind}` }, label),
        h("span", { class: "month-tile__cost" }, formatCost(month[kind].cost)),
      ),
    ),
  );
  button.addEventListener("click", () => ctx.nav.push(monthDetailPage(month.month)));
  return h("li", {}, button);
}
