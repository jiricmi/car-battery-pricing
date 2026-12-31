import "./panel.css";
import { h, type Attributes, type Child } from "./dom.ts";
import { icon } from "./icon.ts";

/** A raised block; its heading, if any, is an `h2` or `h3` among the children. */
export function panel(attributes: Omit<Attributes, "class">, ...children: Child[]): HTMLElement {
  return h("div", { ...attributes, class: "panel" }, ...children);
}

/** The heading of a warning panel or of the error banner, with the warning icon. */
export function warningTitle(level: "h2" | "h3", text: string): HTMLElement {
  return h(level, { class: "warning-title" }, icon("triangle-alert"), h("span", {}, text));
}
