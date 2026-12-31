import "./dock.css";
import { bottomBar } from "./bottom-bar.ts";
import { h, type Child } from "./dom.ts";

/** Pinned to the bottom of a full-screen page; the last child of the page's element. */
export function dock(...children: Child[]): HTMLElement {
  return bottomBar(h("div", { class: "dock" }, ...children));
}
