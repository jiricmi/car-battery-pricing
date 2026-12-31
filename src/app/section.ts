import "./section.css";
import { h, type Child } from "./dom.ts";

/** A titled part of a screen. A title with tags is passed as a node. */
export function section(title: string | Node, ...children: Child[]): HTMLElement {
  return h("section", { class: "section" }, h("h2", {}, title), ...children);
}
