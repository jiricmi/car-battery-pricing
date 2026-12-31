import "./price-lists.css";
import {
  addPriceList,
  editPriceList,
  newPriceListDraft,
  priceListDraft,
  priceListName,
  type PriceBandDraft,
  type PriceListDraft,
  type PriceListId,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { field } from "../../app/field.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";

const TERMS: { key: Exclude<keyof PriceBandDraft, "name">; label: string; inputmode: string }[] = [
  { key: "pricePerKwh", label: "Kč/kWh", inputmode: "decimal" },
  { key: "freeMinutes", label: "Min zdarma", inputmode: "numeric" },
  { key: "feePerMinute", label: "Kč/min pak", inputmode: "decimal" },
];

/** "Upravit" (docs/spec.md §5.5): the terms of each Price band. */
export function editPriceListPage(id: PriceListId): Page {
  return editorPage({
    title: "Upravit ceník",
    withStart: false,
    open: (ctx) => priceListDraft(ctx.app.doc, id),
    command: editPriceList,
    toast: "Ceník uložen",
  });
}

/** "＋ Nový ceník od…": a copy of the newest one with a new start. */
export function newPriceListPage(operator: string): Page {
  return editorPage({
    title: "Nový ceník",
    withStart: true,
    open: (ctx) => newPriceListDraft(ctx.app.doc, operator, ctx.app.context().now),
    command: addPriceList,
    toast: "Ceník přidán",
  });
}

type EditorOptions = {
  title: string;
  /** Has "Platí od", as a new Price list needs a start. */
  withStart: boolean;
  open(ctx: ScreenContext): PriceListDraft | null;
  command: typeof addPriceList;
  toast: string;
};

function editorPage(options: EditorOptions): Page {
  // The draft lives as long as the page, so re-renders keep what is typed.
  let draft: PriceListDraft | null = null;
  return {
    render(ctx) {
      draft ??= options.open(ctx);
      return draft
        ? editor(ctx, options, draft)
        : h("section", {}, pageHeader(ctx, options.title), h("p", { class: "screen screen__empty" }, "Ceník už neexistuje."));
    },
  };
}

/** The form; what is typed goes straight to `draft`. */
function editor(ctx: ScreenContext, { title, withStart, command, toast }: EditorOptions, draft: PriceListDraft): HTMLElement {
  const save = h("button", { class: "button button--primary", type: "button" }, "Uložit");
  const error = h("p", { class: "field__error price-list__error", "aria-live": "polite" });

  /** Dry-runs the save: Uložit is enabled only for a valid form. */
  function update(): void {
    const result = command(ctx.app.doc, draft, ctx.app.context());
    save.disabled = !result.ok;
    error.textContent = result.ok ? "" : result.error;
  }

  save.addEventListener("click", async () => {
    save.disabled = true;
    const result = await ctx.app.apply(command, draft);
    if (!result.ok) {
      save.disabled = false;
      showToast(result.error, "error");
      return;
    }
    showToast(toast);
    ctx.nav.back();
  });

  const element = h(
    "section",
    {},
    pageHeader(ctx, title, save),
    h(
      "div",
      { class: "screen" },
      h("p", { class: "price-lists__note" }, priceListName(draft)),
      withStart ? startCard(draft, update) : null,
      ...draft.bands.map((band, index) => bandCard(band, index, update)),
      error,
      h("p", { class: "card__hint" }, "Změna neovlivní už zapsaná nabíjení."),
    ),
  );
  update();
  return element;
}

function startCard(draft: PriceListDraft, onChange: () => void): HTMLElement {
  const input = h("input", { class: "field__input", id: "price-list-from", type: "date", value: draft.validFrom ?? "" });
  input.addEventListener("input", () => {
    draft.validFrom = input.value;
    onChange();
  });
  return h(
    "section",
    { class: "card" },
    field("price-list-from", "Platí od", input, h("p", { class: "field__hint" }, "Dosavadní ceník skončí den předtím.")),
  );
}

function bandCard(band: PriceBandDraft, index: number, onChange: () => void): HTMLElement {
  const cells = TERMS.map(({ key, label, inputmode }) => {
    const id = `price-list-${index}-${key}`;
    const input = h("input", { class: "field__input", id, type: "text", inputmode, autocomplete: "off", value: band[key] });
    input.addEventListener("input", () => {
      band[key] = input.value;
      onChange();
    });
    return field(id, label, input);
  });
  return h(
    "section",
    { class: "card", role: "group", "aria-label": band.name },
    h("h2", { class: "card__title" }, band.name),
    h("div", { class: "price-list__cells" }, ...cells),
  );
}
