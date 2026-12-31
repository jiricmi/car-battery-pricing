import "./row.css";
import { h, type Child } from "./dom.ts";
import { icon } from "./icon.ts";

/** A row of a list. Its lines are spans, usually `rowTitle` and `rowText`. */
export function row(...lines: Child[]): HTMLElement {
  return h("div", { class: "row" }, body(lines));
}

/** A row that opens a page: a button with a chevron. */
export function rowButton(onOpen: () => void, ...lines: Child[]): HTMLButtonElement {
  const element = h("button", { class: "row", type: "button" }, body(lines), icon("chevron-right", 20));
  element.addEventListener("click", onOpen);
  return element;
}

export function rowTitle(...children: Child[]): HTMLElement {
  return h("span", { class: "row__title" }, ...children);
}

/** A muted line under the title. */
export function rowText(...children: Child[]): HTMLElement {
  return h("span", { class: "row__text" }, ...children);
}

function body(lines: Child[]): HTMLElement {
  return h("span", { class: "row__body" }, ...lines);
}
