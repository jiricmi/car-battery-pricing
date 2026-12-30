import "./price-lists.css";
import { operatorPriceListRows, type OperatorPriceListRow } from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { operatorPriceListsPage } from "./operator-price-lists-page.ts";

/** "Ceníky veřejného nabíjení" card (docs/spec.md §5.5): one row per Operator, opening its page. */
export function priceListsSection(ctx: ScreenContext): HTMLElement {
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Ceníky veřejného nabíjení"),
    ...operatorPriceListRows(ctx.app.doc, ctx.app.context().now).map((row) => operatorRow(ctx, row)),
    h(
      "p",
      { class: "card__hint price-lists__hint" },
      "Ceníky jsou součástí appky a obnoví se s její novou verzí. Použije se ten, který platil v den nabíjení.",
    ),
  );
}

function operatorRow(ctx: ScreenContext, { operator, name, terms, upcoming }: OperatorPriceListRow): HTMLElement {
  const button = h(
    "button",
    { class: "price-list-row", type: "button" },
    h("span", { class: "price-list-row__name" }, name),
    h("span", { class: "price-list-row__go", "aria-hidden": "true" }, "›"),
    h("span", { class: "price-list-row__terms" }, terms),
    upcoming === null ? null : h("span", { class: "price-list-row__terms price-list-row__terms--upcoming" }, upcoming),
  );
  button.addEventListener("click", () => ctx.nav.push(operatorPriceListsPage(operator)));
  return button;
}
