import "./facts.css";
import { h, type Child } from "./dom.ts";

export type Fact = [label: string, ...value: Child[]];

/** Label and value pairs that are only read, e.g. the last Backup and its folder. */
export function facts(...pairs: Fact[]): HTMLElement {
  return h(
    "dl",
    { class: "facts" },
    ...pairs.map(([label, ...value]) => h("div", { class: "facts__pair" }, h("dt", {}, label), h("dd", {}, ...value))),
  );
}

/** A part of a value that isn't broken across lines, e.g. a date. */
export function factPart(text: string): HTMLElement {
  return h("span", { class: "facts__part" }, text);
}
