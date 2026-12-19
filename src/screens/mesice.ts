import "./mesice/mesice.css";
import {
  formatCzk,
  formatKwh,
  formatMonth,
  listMonths,
  monthStatusLabel,
  outstanding,
  type MonthSummary,
} from "../core/index.ts";
import { h } from "../app/dom.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { capitalize } from "./mesice/capitalize.ts";
import { monthDetailPage } from "./mesice/month-detail.ts";
import { prototypeVariant } from "../app/prototype-switcher.ts";
import { mesicePrototype } from "./mesice/prototype/mesice-prototype.ts";

export const mesiceScreen: TabScreen = {
  tab: "mesice",
  label: "Měsíce",
  render: (ctx) => {
    // PROTOTYPE (throwaway, never merge): `?variant=` on the dev server.
    const variant = prototypeVariant();
    if (variant) return mesicePrototype(ctx, variant);
    const months = listMonths(ctx.app.doc);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Měsíce"),
      outstandingCard(ctx),
      months.length === 0
        ? h("p", { class: "screen__empty" }, "Zatím tu nejsou žádná nabíjení.")
        : h("ul", { class: "month-list" }, ...months.map((month) => monthRow(ctx, month))),
    );
  },
};

/** Big "Zbývá zaplatit"; negative Outstanding shows as "Přeplaceno". */
function outstandingCard(ctx: ScreenContext): HTMLElement {
  const amount = outstanding(ctx.app.doc);
  const overpaid = amount < 0;
  return h(
    "div",
    { class: "card outstanding" },
    h("p", { class: "outstanding__label" }, overpaid ? "Přeplaceno" : "Zbývá zaplatit"),
    h("p", { class: "outstanding__amount" }, formatCzk(Math.abs(amount))),
  );
}

function monthRow(ctx: ScreenContext, { month, kwh, total, status }: MonthSummary): HTMLElement {
  const button = h(
    "button",
    { class: "month-row", type: "button" },
    h("span", { class: "month-row__name" }, capitalize(formatMonth(month))),
    h("span", { class: "month-row__total" }, formatCzk(total)),
    h("span", { class: "month-row__kwh" }, formatKwh(kwh)),
    h("span", { class: `month-status month-status--${status.kind}` }, monthStatusLabel(status)),
  );
  button.addEventListener("click", () => ctx.nav.push(monthDetailPage(month)));
  return h("li", {}, button);
}
