import { formatDecimal, formatPricePerKwh, setPrice } from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";

export type PriceSection = {
  element: HTMLElement;
  /** Puts a price into the field without saving it (for the invoice calculator). */
  fill(price: number): void;
};

/** "Cena za kWh" card: field + "Uložit". */
export function priceSection(ctx: ScreenContext): PriceSection {
  const { price } = ctx.app.doc.settings;

  const input = h("input", {
    class: "field__input",
    id: "price",
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    placeholder: "např. 4,03",
    "aria-describedby": "price-error",
    value: price === null ? "" : formatDecimal(price, 2),
  });
  const error = h("p", { class: "field__error", id: "price-error", "aria-live": "polite" });
  const save = h("button", { class: "button button--primary", type: "submit" }, "Uložit");

  const form = h(
    "form",
    { class: "card", novalidate: true },
    h("h2", { class: "card__title" }, "Cena za kWh"),
    h(
      "p",
      {},
      price === null ? "Cena zatím není nastavená." : `Aktuální cena: ${formatPricePerKwh(price)}`,
    ),
    h(
      "div",
      { class: "field" },
      h("label", { class: "field__label", for: "price" }, "Nová cena (Kč/kWh, včetně DPH)"),
      input,
      error,
    ),
    save,
    h("p", { class: "card__hint" }, "Změna platí jen pro nová nabíjení, zapsaná se nepřepočítají."),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    save.disabled = true;
    const result = await ctx.app.apply(setPrice, { price: input.value });
    save.disabled = false;
    if (result.ok) {
      // The screen re-renders with the saved price; just confirm it.
      const saved = result.doc.settings.price;
      showToast(saved === null ? "Uloženo" : `Cena uložena: ${formatPricePerKwh(saved)}`);
    } else {
      error.textContent = result.error;
      input.setAttribute("aria-invalid", "true");
    }
  });
  input.addEventListener("input", () => {
    error.textContent = "";
    input.removeAttribute("aria-invalid");
  });

  return {
    element: form,
    fill(value) {
      input.value = formatDecimal(value, 2);
      input.dispatchEvent(new Event("input"));
    },
  };
}
