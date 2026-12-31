import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";
import { aboutFooter } from "./nastaveni/about-footer.ts";
import { backupSection } from "./nastaveni/backup-section.ts";
import { homeChargingSection } from "./nastaveni/home-charging-section.ts";
import { priceListsSection } from "./nastaveni/price-lists-section.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  icon: "settings-2",
  render: (ctx) =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      homeChargingSection(ctx),
      priceListsSection(ctx),
      backupSection(ctx),
      aboutFooter(),
    ),
};
