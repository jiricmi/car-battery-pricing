// The bar of lit cells: battery before → after, free minutes used, a
// month's Home / Public split. Which cells are filled is decided in core.
import "./cell-bar.css";
import { barCells, type BarLabel, type BarSegment } from "../core/index.ts";
import { h } from "./dom.ts";

export type CellBar = {
  element: HTMLElement;
  /** The cells aren't recreated, so they light up and go out smoothly. */
  show(segments: readonly BarSegment[], labels?: readonly BarLabel[]): void;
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

/** A light running through the cells: something is going on, no telling for how long. Still when animations are off. */
export function runningCellBar(label: string): HTMLElement {
  const cells = Array.from({ length: 30 }, (_, index) => {
    const cell = h("span", { class: "cell-bar__cell cell-bar__cell--running" });
    cell.style.animationDelay = `${index * 40}ms`;
    return cell;
  });
  return h("div", { class: "cell-bar", role: "progressbar", "aria-label": label }, h("div", { class: "cell-bar__cells" }, ...cells));
}

/** Takes its share of the free space, so labels close to each other don't overlap. */
function space(share: number): HTMLElement {
  const element = h("span");
  element.style.flexGrow = String(share);
  return element;
}
