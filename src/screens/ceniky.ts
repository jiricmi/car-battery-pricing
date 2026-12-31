import "./ceniky.css";
import { operatorRates, operatorsWithPriceList, type BandRate, type OperatorRates } from "../core/index.ts";
import { chip, chipRow, setPressed } from "../app/chip.ts";
import { h, unbroken } from "../app/dom.ts";
import { rowButton, rowText, rowTitle } from "../app/row.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { operatorPriceListsPage } from "./nastaveni/operator-price-lists-page.ts";

/** The Operator the user tapped, kept while the app runs. */
let picked: string | null = null;

/** Ceníky (docs/spec.md §5.7): what an Operator charges now and how long standing there is free. */
export const cenikyScreen: TabScreen = {
  tab: "ceniky",
  label: "Ceníky",
  icon: "tag",
  render(ctx) {
    const operators = operatorsWithPriceList(ctx.app.doc);
    let operator = operators.find((name) => name === picked) ?? operators[0]!;

    const chips = operators.map((name) =>
      chip(name, name === operator, () => {
        picked = operator = name;
        chips.forEach((each, index) => setPressed(each, operators[index] === name));
        showRates();
        showPlan();
      }),
    );
    const rates = h("div", { class: "rates" });
    const plan = h("div", {});

    const read = (): OperatorRates => operatorRates(ctx.app.doc, operator, ctx.app.context().now);
    const showRates = (): void => rates.replaceChildren(...ratesView(read()));
    const showPlan = (): void => plan.replaceChildren(planRow(ctx, operator, read().plan));
    showRates();
    showPlan();
    everyMinute(ctx, rates, showRates);

    return h("section", { class: "screen" }, h("h1", {}, "Ceníky"), chipRow(...chips), rates, plan);
  },
};

function ratesView({ bands, upcoming, warning }: OperatorRates): HTMLElement[] {
  return [
    warning && h("p", {}, h("strong", {}, unbroken(warning))),
    bands.length === 0
      ? h("p", {}, "Dnes žádný ceník neplatí.")
      : h("div", { class: "rates__bands" }, ...bands.map(bandBlock)),
    upcoming && h("p", { class: "hint" }, unbroken(upcoming)),
  ].filter((part) => part instanceof HTMLElement);
}

function bandBlock({ name, price, change, free, minutes }: BandRate): HTMLElement {
  return h(
    "div",
    { class: "rate" },
    h("h2", {}, name),
    h("p", { class: "rate__price" }, h("span", { class: "rate__value" }, price), " ", h("span", { class: "rate__unit" }, "Kč/kWh")),
    change && h("p", { class: "rate__change" }, unbroken(change)),
    free
      ? h(
          "p",
          { class: "rate__free" },
          h("span", {}, "Zdarma do ", h("strong", { class: "rate__until" }, free.until)),
          " ",
          h("span", {}, unbroken(free.terms)),
        )
      : h("p", {}, unbroken(minutes ?? "")),
  );
}

function planRow(ctx: ScreenContext, operator: string, plan: string): HTMLElement {
  return rowButton(
    () => ctx.nav.push(operatorPriceListsPage(operator)),
    rowTitle(`Tarif ${plan}`),
    rowText("Změnit tarif nebo upravit ceník"),
  );
}

/** Calls `update` when the clock's minute changes, also after a return from the background, while `element` is on screen. */
function everyMinute({ app }: ScreenContext, element: HTMLElement, update: () => void): void {
  const minute = (): number => Math.floor(app.context().now.getTime() / 60_000);
  let shown = minute();
  const timer = setInterval(() => {
    if (!element.isConnected) return clearInterval(timer);
    if (minute() === shown) return;
    shown = minute();
    update();
  }, 1000);
}
