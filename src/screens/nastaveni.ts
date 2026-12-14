import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";
import { showToast } from "../app/toast.ts";
import { backupSection } from "./nastaveni/backup-section.ts";
import { invoiceCalculator } from "./nastaveni/invoice-calculator.ts";
import { priceSection } from "./nastaveni/price-section.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  render: (ctx) => {
    const price = priceSection(ctx);
    const calculator = invoiceCalculator((value) => {
      price.fill(value);
      price.element.scrollIntoView({ block: "nearest", behavior: "smooth" });
      showToast("Cena vložena, uložte ji tlačítkem Uložit");
    });
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      price.element,
      calculator,
      backupSection(ctx),
    );
  },
};
