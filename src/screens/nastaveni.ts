import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";

export const nastaveniScreen: TabScreen = {
  tab: "nastaveni",
  label: "Nastavení",
  render: () =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Nastavení"),
      h("p", { class: "screen__empty" }, "Tady bude cena za kWh a záloha."),
    ),
};
