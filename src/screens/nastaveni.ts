import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";
import { aboutFooter } from "./nastaveni/about-footer.ts";
import { backupSection } from "./nastaveni/backup-section.ts";
import { homeChargingSection } from "./nastaveni/home-charging-section.ts";
import { priceListsSection } from "./prototype/nastaveni-prototype.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  render: (ctx) =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      homeChargingSection(ctx),
      import.meta.env.DEV && priceListsSection(ctx), // PROTOTYPE (#131)
      backupSection(ctx),
      aboutFooter(),
    ),
};
