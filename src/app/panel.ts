import "./panel.css";
import { h, type Attributes, type Child } from "./dom.ts";

/** A raised block; its heading, if any, is an `h2` or `h3` among the children. */
export function panel(attributes: Omit<Attributes, "class">, ...children: Child[]): HTMLElement {
  return h("div", { ...attributes, class: "panel" }, ...children);
}
