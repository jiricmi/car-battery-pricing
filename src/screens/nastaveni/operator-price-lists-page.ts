import "./price-lists.css";
import { deleteOwnPriceList, operatorPage, pickPlan, type OperatorPage, type PriceListVersion } from "../../core/index.ts";
import { chip, chipRow } from "../../app/chip.ts";
import { button, buttonRow } from "../../app/button.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { row, rowText, rowTitle } from "../../app/row.ts";
import { section } from "../../app/section.ts";
import { tag } from "../../app/tag.ts";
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
  const note = planNote ? h("p", {}, planNote) : null;
  if (plans.length === 0) return note;

  async function pick(plan: string): Promise<void> {
    // The page re-renders with the picked Plan.
    const result = await ctx.app.apply(pickPlan, { operator, plan });
    if (!result.ok) showToast(result.error, "error");
  }
  return section(
    "Váš tarif",
    chipRow(...plans.map(({ plan, label, selected }) => chip(label, selected, () => void pick(plan)))),
    note,
    h(
      "p",
      { class: "hint" },
      "V Zápisu se počítá s tímto tarifem. Měsíční poplatek se do ceny nabíjení nezapočítává.",
    ),
  );
}

function addButton(ctx: ScreenContext, operator: string): HTMLElement {
  const add = button("＋ Nový ceník od…");
  add.addEventListener("click", () => ctx.nav.push(newPriceListPage(operator)));
  // Apart from the last Price list's own buttons.
  return h("div", { class: "section" }, add);
}

function versionCard(ctx: ScreenContext, { id, own, mark, validity, state, bands }: PriceListVersion): HTMLElement {
  const edit = button("Upravit");
  edit.addEventListener("click", () => ctx.nav.push(editPriceListPage(id)));

  // The page re-renders without the user's version.
  async function drop(done: string): Promise<void> {
    const result = await ctx.app.apply(deleteOwnPriceList, id);
    if (result.ok) showToast(done);
    else showToast(result.error, "error");
  }
  const revert = button("Vrátit původní");
  revert.addEventListener("click", () => void drop("Ceník vrácen na původní"));

  return section(
    h(
      "span",
      { class: "price-list__title" },
      h("span", {}, validity),
      " ",
      h("span", { class: "price-list__tags" }, tag(state, state === "platí teď"), " ", mark && tag(mark)),
    ),
    h("div", {}, ...bands.map(bandRow)),
    bands.some(({ night }) => night !== null) ? h("p", { class: "hint" }, "Odhad počítá s denní sazbou.") : null,
    buttonRow(
      edit,
      own === "edited" ? revert : null,
      own === "added" ? twoStepButton({ label: "Smazat", onConfirm: () => drop("Ceník smazán") }) : null,
    ),
  );
}

function bandRow({ name, price, terms, night }: PriceListVersion["bands"][number]): HTMLElement {
  const [amount, unit] = price.split(" ");
  return row(
    h(
      "span",
      { class: "price-list__band" },
      rowTitle(name),
      " ",
      h("span", { class: "price-list__price" }, amount, " ", h("span", { class: "price-list__unit" }, unit)),
    ),
    rowText(terms),
    night && rowText(night),
  );
}
