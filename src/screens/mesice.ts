import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";

export const mesiceScreen: TabScreen = {
  tab: "mesice",
  label: "Měsíce",
  render: () =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Měsíce"),
      h("p", { class: "screen__empty" }, "Tady bude přehled měsíců a plateb."),
    ),
};
