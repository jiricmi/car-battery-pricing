import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";
import { backupSection } from "./nastaveni/backup-section.ts";
import { priceSection } from "./nastaveni/price-section.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  render: (ctx) => {
    const price = priceSection(ctx);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      price.element,
      backupSection(ctx),
    );
  },
};
