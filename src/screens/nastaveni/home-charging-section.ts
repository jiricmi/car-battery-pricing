import "./home-charging-section.css";
import { formatDecimal, formatTyped, homeChargingToast, saveHomeCharging } from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { field } from "../../app/field.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";

const PRICE_HINT =
  "Kolik platíte za 1 kWh v nízkém tarifu, včetně distribuce, poplatků a DPH. Stálé měsíční platby (jistič) nepočítejte.";

/**
 * "Nabíjení doma" card (docs/spec.md §5.5): Cena za kWh and the Battery,
 * one shared "Uložit", disabled while the fields are invalid.
 */
export function homeChargingSection(ctx: ScreenContext): HTMLElement {
  const { price, battery } = ctx.app.doc.settings;

  const input = (id: string, value: string, placeholder: string): HTMLInputElement =>
    h("input", {
      class: "field__input",
      id,
      type: "text",
      inputmode: "decimal",
      autocomplete: "off",
      placeholder,
      value,
    });
  const priceInput = input("home-price", price === null ? "" : formatDecimal(price, 2), "např. 4,03");
  const capInput = input("home-cap", formatTyped(battery.cap), "např. 77");
  const lossInput = input("home-loss", formatTyped(battery.loss), "např. 12");

  const error = h("p", { class: "field__error home-charging__error", "aria-live": "polite" });
  const save = h("button", { class: "button button--primary home-charging__save", type: "submit" }, "Uložit");

  const formInput = () => ({ price: priceInput.value, cap: capInput.value, loss: lossInput.value });
  // Quiet until something is typed, so a first run doesn't open on an error.
  let touched = false;

  /** Dry-runs the save: Uložit is enabled only for a valid card. */
  function update(): void {
    const result = saveHomeCharging(ctx.app.doc, formInput(), ctx.app.context());
    save.disabled = !result.ok;
    error.textContent = result.ok || !touched ? "" : result.error;
  }

  for (const each of [priceInput, capInput, lossInput]) {
    each.addEventListener("input", () => {
      touched = true;
      update();
    });
  }

  const form = h(
    "form",
    { class: "card", novalidate: true },
    h("h2", { class: "card__title" }, "Nabíjení doma"),
    field("home-price", "Cena za kWh (Kč, včetně DPH)", priceInput, h("p", { class: "card__hint" }, PRICE_HINT)),
    h("h3", { class: "home-charging__group" }, "Baterie (jen pro zápis v procentech)"),
    field("home-cap", "Kapacita baterie (kWh)", capInput),
    field("home-loss", "Ztráty při nabíjení (%)", lossInput),
    error,
    save,
    h("p", { class: "card__hint" }, "Změna se týká jen nových nabíjení, zapsaná se nepřepočítají."),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    const before = ctx.app.doc;
    const result = await ctx.app.apply(saveHomeCharging, formInput());
    if (result.ok) {
      // The screen re-renders with the saved values; just confirm them.
      showToast(homeChargingToast(before, result.doc));
    } else {
      save.disabled = false;
      error.textContent = result.error;
    }
  });

  update();
  return form;
}
