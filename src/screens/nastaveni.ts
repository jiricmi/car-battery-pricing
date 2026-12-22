import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";
import { aboutFooter } from "./nastaveni/about-footer.ts";
import { protoBackupCard } from "./nastaveni/backup-cards.prototype.ts";
import { homeChargingSection } from "./nastaveni/home-charging-section.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  render: (ctx) =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      homeChargingSection(ctx),
      protoBackupCard(ctx),
      aboutFooter(),
    ),
};
