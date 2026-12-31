// The bar of lit cells: battery before → after, free minutes used, a
// month's Home / Public split. Which cells are filled is decided in core.
import "./cell-bar.css";
import { barCells, type BarSegment } from "../core/index.ts";
import { h } from "./dom.ts";

/** A text under the bar; `at`: where, from 0 (left end) to 1 (right end). */
export type CellBarLabel = { text: string; at: number; over?: boolean };

export type CellBar = {
  element: HTMLElement;
  /** The cells aren't recreated, so they light up and go out smoothly. */
  show(segments: readonly BarSegment[], labels?: readonly CellBarLabel[]): void;
};

/** 30 cells, 14 in a month tile. Only the labels are read by a screen reader. */
export function cellBar(count: 30 | 14 = 30): CellBar {
  const cells = Array.from({ length: count }, () => h("span", { class: "cell-bar__cell" }));
  const texts = h("div", { class: "cell-bar__labels" });
  return {
    element: h("div", { class: "cell-bar" }, h("div", { class: "cell-bar__cells", "aria-hidden": "true" }, ...cells), texts),
    show(segments, labels = []) {
      barCells(count, segments).forEach((look, index) => {
        cells[index]!.className = look === null ? "cell-bar__cell" : `cell-bar__cell cell-bar__cell--${look}`;
      });
      texts.hidden = labels.length === 0;
      texts.replaceChildren(
        ...labels.flatMap(({ text, at, over }, index) => [
          space(at - (labels[index - 1]?.at ?? 0)),
          h("span", { class: over ? "cell-bar__label cell-bar__label--over" : "cell-bar__label" }, text),
        ]),
        space(1 - (labels.at(-1)?.at ?? 0)),
      );
    },
  };
}

/** Takes its share of the free space, so labels close to each other don't overlap. */
function space(share: number): HTMLElement {
  const element = h("span");
  element.style.flexGrow = String(share);
  return element;
}
