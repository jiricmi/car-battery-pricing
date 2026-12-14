import "./invoice-calculator.css";
import { formatPricePerKwh, invoicePrice, type InvoicePriceInput } from "../../core/index.ts";
import { h } from "../../app/dom.ts";

type ItemKey = Exclude<keyof InvoicePriceInput, "pricesExcludeVat">;

/** Night-tariff items as they're called on the invoice. */
const ITEMS: { key: ItemKey; label: string; placeholder: string }[] = [
  { key: "energy", label: "Silová elektřina NT", placeholder: "např. 2500" },
  { key: "distribution", label: "Distribuce NT", placeholder: "např. 271,40" },
  { key: "systemServices", label: "Systémové služby", placeholder: "např. 170" },
  { key: "electricityTax", label: "Daň z elektřiny", placeholder: "např. 28,30" },
  { key: "other", label: "Ostatní", placeholder: "0" },
];

/**
 * Collapsible "Výpočet z faktury" card. Computes the Price per kWh live from
 * the invoice items; "Použít tuto cenu" hands it to `onUse`. Its inputs are
 * never stored: they reset whenever the screen re-renders.
 */
export function invoiceCalculator(onUse: (price: number) => void): HTMLElement {
  const inputs = ITEMS.map(({ key, label, placeholder }) => {
    const input = h("input", {
      class: "field__input",
      id: `invoice-${key}`,
      type: "text",
      inputmode: "decimal",
      autocomplete: "off",
      placeholder,
    });
    const field = h(
      "div",
      { class: "field" },
      h("label", { class: "field__label", for: `invoice-${key}` }, `${label} (Kč/MWh)`),
      input,
    );
    return { key, input, field };
  });

  const excludesVat = h("input", { type: "checkbox", id: "invoice-vat", checked: true });
  const result = h("p", { class: "invoice__result", "aria-live": "polite" });
  const use = h("button", { class: "button button--primary", type: "button" }, "Použít tuto cenu");

  let price: number | null = null;
  const update = (): void => {
    const input = Object.fromEntries(inputs.map(({ key, input }) => [key, input.value])) as Record<
      ItemKey,
      string
    >;
    const outcome = invoicePrice({ ...input, pricesExcludeVat: excludesVat.checked });
    price = outcome.ok && outcome.price > 0 ? outcome.price : null;
    result.textContent = outcome.ok ? `Cena: ${formatPricePerKwh(outcome.price)}` : outcome.error;
    result.classList.toggle("invoice__result--error", !outcome.ok);
    use.disabled = price === null;
  };

  for (const { input } of inputs) input.addEventListener("input", update);
  excludesVat.addEventListener("change", update);
  use.addEventListener("click", () => {
    if (price !== null) onUse(price);
  });
  update();

  return h(
    "details",
    { class: "card invoice" },
    h("summary", { class: "invoice__summary" }, "Výpočet ceny z faktury"),
    h(
      "p",
      { class: "card__hint invoice__intro" },
      "Opište ceny za nízký tarif v Kč/MWh. Stálé měsíční platby nezadávejte.",
    ),
    ...inputs.map(({ field }) => field),
    h("label", { class: "invoice__toggle", for: "invoice-vat" }, excludesVat, "Ceny jsou bez DPH"),
    result,
    use,
  );
}
