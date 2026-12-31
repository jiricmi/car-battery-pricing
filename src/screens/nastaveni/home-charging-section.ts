import "./home-charging.css";
import { formatDecimal, formatTyped, homeChargingToast, invalidHomeCharging, saveHomeCharging } from "../../core/index.ts";
import { button } from "../../app/button.ts";
import { h } from "../../app/dom.ts";
import { errorLine } from "../../app/error-line.ts";
import { field, largeField, setInvalid } from "../../app/field.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { section } from "../../app/section.ts";
import { showToast } from "../../app/toast.ts";

const PRICE_HINT =
  "Kolik platíte za 1 kWh v nízkém tarifu, včetně distribuce, poplatků a DPH. Stálé měsíční platby (jistič) nepočítejte.";

/**
 * "Nabíjení doma" section (docs/spec.md §5.5): Cena za kWh and the Battery,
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

  const error = errorLine();
  // Why Uložit is disabled before anything is typed, as on the first run.
  const missing = h("p", { class: "hint" });
  const save = button("Uložit", "primary");
  save.type = "submit";

  const inputs = { price: priceInput, cap: capInput, loss: lossInput };
  const formInput = () => ({ price: priceInput.value, cap: capInput.value, loss: lossInput.value });
  // Quiet until something is typed, so a first run doesn't open on an error.
  let touched = false;

  /** Dry-runs the save: Uložit is enabled only for a valid card. */
  function update(): void {
    const result = saveHomeCharging(ctx.app.doc, formInput(), ctx.app.context());
    save.disabled = !result.ok;
    error.show(result.ok || !touched ? "" : result.error);
    missing.textContent = result.ok || touched ? "" : result.error;
    missing.hidden = missing.textContent === "";
    const invalid = invalidHomeCharging(formInput());
    for (const [key, each] of Object.entries(inputs)) setInvalid(each, invalid.includes(key as keyof typeof inputs));
  }

  for (const each of Object.values(inputs)) {
    each.addEventListener("input", () => {
      touched = true;
      update();
    });
  }

  const form = h(
    "form",
    { class: "stack", novalidate: true },
    largeField("home-price", "Cena za kWh (Kč, včetně DPH)", priceInput, h("p", { class: "field__hint" }, PRICE_HINT)),
    h(
      "div",
      { class: "stack", role: "group", "aria-labelledby": "home-battery" },
      h("h3", { id: "home-battery" }, "Baterie (jen pro zápis v procentech)"),
      h(
        "div",
        { class: "home-charging__battery" },
        field("home-cap", "Kapacita baterie (kWh)", capInput),
        field("home-loss", "Ztráty při nabíjení (%)", lossInput),
      ),
    ),
    error.element,
    missing,
    save,
    h("p", { class: "hint" }, "Změna se týká jen nových nabíjení, zapsaná se nepřepočítají."),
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
      error.show(result.error);
    }
  });

  update();
  return section("Nabíjení doma", form);
}
