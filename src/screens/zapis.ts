import { h } from "../app/dom.ts";
import type { TabScreen } from "../app/screen.ts";

export const zapisScreen: TabScreen = {
  tab: "zapis",
  label: "Zápis",
  render: () =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Zápis"),
      h("p", { class: "screen__empty" }, "Tady bude formulář pro zápis nabíjení."),
    ),
};
