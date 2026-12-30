import "./price-lists.css";
import { operatorPage, pickPlan, type OperatorPage, type PriceListVersion } from "../../core/index.ts";
import { chip, chipRow } from "../../app/chip.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";

/** The Operator's page (docs/spec.md §5.5): its Plans to pick from and the picked one's Price lists. */
export function operatorPriceListsPage(operator: string): Page {
  return {
    render(ctx) {
      const page = operatorPage(ctx.app.doc, operator, ctx.app.context().now);
      return h(
        "section",
        {},
        pageHeader(ctx, `Ceník ${operator}`),
        h("div", { class: "screen" }, planCard(ctx, operator, page), ...page.versions.map(versionCard)),
      );
    },
  };
}

function planCard(ctx: ScreenContext, operator: string, { plans, planNote }: OperatorPage): HTMLElement | null {
  const note = planNote === null ? null : h("p", { class: "price-lists__note" }, planNote);
  if (plans.length === 0) return note;

  async function pick(plan: string): Promise<void> {
    // The page re-renders with the picked Plan.
    const result = await ctx.app.apply(pickPlan, { operator, plan });
    if (!result.ok) showToast(result.error, "error");
  }
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Váš tarif"),
    chipRow(...plans.map(({ plan, label, selected }) => chip(label, selected, () => void pick(plan)))),
    note,
    h(
      "p",
      { class: "card__hint" },
      "V Zápisu se počítá s tímto tarifem. Měsíční poplatek se do ceny nabíjení nezapočítává.",
    ),
  );
}

function versionCard({ validity, state, bands }: PriceListVersion): HTMLElement {
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, validity, " ", h("span", { class: "price-list__state" }, state)),
    ...bands.map(({ name, terms, night }) =>
      h(
        "div",
        { class: "price-list__band" },
        h("strong", {}, name),
        h("span", { class: "price-list__terms" }, terms),
        night === null ? null : h("span", { class: "price-list__terms" }, night),
      ),
    ),
    bands.some(({ night }) => night !== null) ? h("p", { class: "card__hint" }, "Odhad počítá s denní sazbou.") : null,
  );
}
