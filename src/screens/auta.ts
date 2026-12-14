import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";

export const autaScreen: TabScreen = {
  tab: "auta",
  label: "Auta",
  render: () =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Auta"),
      h("p", { class: "screen__empty" }, "Tady bude seznam aut."),
    ),
};
