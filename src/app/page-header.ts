import "./page-header.css";
import { h } from "./dom.ts";
import { icon } from "./icon.ts";
import type { ScreenContext } from "./screen.ts";

/**
 * Header of a full-screen page: back arrow (= Zrušit, discards unsaved
 * changes), title and optional actions on the right (e.g. "Uložit").
 */
export function pageHeader(ctx: ScreenContext, title: string, ...actions: HTMLElement[]): HTMLElement {
  const backButton = h("button", { class: "page-header__back", type: "button", "aria-label": "Zpět" }, icon("arrow-left"));
  backButton.addEventListener("click", () => ctx.nav.back());
  return h(
    "header",
    { class: "page-header" },
    backButton,
    h("h1", { class: "page-header__title" }, title),
    h("div", { class: "page-header__actions" }, ...actions),
  );
}
