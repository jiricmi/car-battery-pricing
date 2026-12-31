import "./price-lists.css";
import { deleteOwnPriceList, operatorPage, pickPlan, type OperatorPage, type PriceListVersion } from "../../core/index.ts";
import { chip, chipRow } from "../../app/chip.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { editPriceListPage, newPriceListPage } from "./price-list-editor.ts";

/** The Operator's page (docs/spec.md §5.5): its Plans to pick from and the picked one's Price lists. */
export function operatorPriceListsPage(operator: string): Page {
  return {
    render(ctx) {
      const page = operatorPage(ctx.app.doc, operator, ctx.app.context().now);
      return h(
        "section",
        {},
        pageHeader(ctx, `Ceník ${operator}`),
        h(
          "div",
          { class: "screen" },
          planCard(ctx, operator, page),
          ...page.versions.map((version) => versionCard(ctx, version)),
          page.versions.length === 0 ? null : addButton(ctx, operator),
        ),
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

function addButton(ctx: ScreenContext, operator: string): HTMLElement {
  const add = h("button", { class: "button price-lists__add", type: "button" }, "＋ Nový ceník od…");
  add.addEventListener("click", () => ctx.nav.push(newPriceListPage(operator)));
  return add;
}

function versionCard(ctx: ScreenContext, { id, mark, validity, state, bands }: PriceListVersion): HTMLElement {
  const edit = h("button", { class: "button", type: "button" }, "Upravit");
  edit.addEventListener("click", () => ctx.nav.push(editPriceListPage(id)));

  // The page re-renders without the user's version.
  async function drop(done: string): Promise<void> {
    const result = await ctx.app.apply(deleteOwnPriceList, id);
    if (result.ok) showToast(done);
    else showToast(result.error, "error");
  }
  const revert = h("button", { class: "button", type: "button" }, "Vrátit původní");
  revert.addEventListener("click", () => void drop("Ceník vrácen na původní"));

  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, validity, " ", h("span", { class: "price-list__state" }, state), " ", mark && h("span", { class: "price-list__mark" }, mark)),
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
    h(
      "div",
      { class: "price-list__actions" },
      edit,
      mark === "upraveno" ? revert : null,
      mark === "vlastní" ? twoStepButton({ label: "Smazat", onConfirm: () => drop("Ceník smazán") }) : null,
    ),
  );
}
