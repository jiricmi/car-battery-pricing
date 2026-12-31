import "./tag.css";
import { ESTIMATE_MARK } from "../core/index.ts";
import { h } from "./dom.ts";

/** A small raised tag, e.g. "upraveno"; `current` fills it green ("platí teď"). */
export function tag(text: string, current = false): HTMLElement {
  return h("span", { class: current ? "tag tag--current" : "tag" }, text);
}

/** The `odhad` mark next to an amount. */
export function estimateMark(): HTMLElement {
  return h("span", { class: "estimate-mark" }, ESTIMATE_MARK);
}
