import "./auta/auta.css";
import { carUsage, lastUsedCarId } from "../core/index.ts";
import { h } from "../app/dom.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { carEditorPage } from "./auta/car-editor.ts";
import { formatCarSpec, formatUsage } from "./auta/car-format.ts";

/** Auta tab: every Car with its usage; tap one to edit it. */
export const autaScreen: TabScreen = {
  tab: "auta",
  label: "Auta",
  render: (ctx) => {
    const add = h("button", { class: "button button--primary auta__add", type: "button" }, "+ Přidat auto");
    add.addEventListener("click", () => ctx.nav.push(carEditorPage()));
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Auta"),
      h("ul", { class: "auta__list" }, ...carRows(ctx)),
      add,
    );
  },
};

function carRows(ctx: ScreenContext): HTMLElement[] {
  const { doc } = ctx.app;
  const lastUsed = lastUsedCarId(doc);
  return doc.cars.map((car) => {
    const row = h(
      "button",
      { class: "card auta__car", type: "button" },
      h("span", { class: "auta__name" }, car.name),
      h("span", { class: "auta__spec" }, formatCarSpec(car)),
      h(
        "span",
        { class: "auta__usage" },
        formatUsage(carUsage(doc, car.id)),
        car.id === lastUsed ? h("span", { class: "auta__last-used" }, " · naposledy použité") : null,
      ),
    );
    row.addEventListener("click", () => ctx.nav.push(carEditorPage({ carId: car.id })));
    return h("li", {}, row);
  });
}
