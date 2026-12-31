import { operatorPriceListRows, type OperatorPriceListRow } from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { rowButton, rowText, rowTitle } from "../../app/row.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { section } from "../../app/section.ts";
import { operatorPriceListsPage } from "./operator-price-lists-page.ts";

/** "Ceníky veřejného nabíjení" section (docs/spec.md §5.5): one row per Operator, opening its page. */
export function priceListsSection(ctx: ScreenContext): HTMLElement {
  return section(
    "Ceníky veřejného nabíjení",
    h("div", {}, ...operatorPriceListRows(ctx.app.doc, ctx.app.context().now).map((each) => operatorRow(ctx, each))),
    h(
      "p",
      { class: "hint" },
      "Ceníky jsou součástí appky a obnoví se s její novou verzí. Použije se ten, který platil v den nabíjení.",
    ),
  );
}

function operatorRow(ctx: ScreenContext, { operator, name, prices, validity, upcoming }: OperatorPriceListRow): HTMLElement {
  return rowButton(
    () => ctx.nav.push(operatorPriceListsPage(operator)),
    rowTitle(name),
    prices && rowText(prices),
    rowText(validity),
    upcoming && rowText(upcoming),
  );
}
