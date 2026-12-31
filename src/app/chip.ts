// Quick-pick chips (`chip.css`): a toggle button per option in a row that
// wraps or scrolls sideways, e.g. Výkon stanice "22 kW", "50 kW", …, "jiný"; and action chips
// that only do something when tapped, e.g. a Place from history. A chip
// only reports the tap; the caller decides what is selected and redraws.
import "./chip.css";
import { h } from "./dom.ts";

/** One chip: a toggle button, `pressed` when its option is selected. */
export function chip(label: string, pressed: boolean, onTap: () => void): HTMLButtonElement {
  return chipButton(label, onTap, { class: "chip", "aria-pressed": String(pressed) });
}

/** Marks a toggle chip, or takes the mark away. */
export function setPressed(chip: HTMLButtonElement, pressed: boolean): void {
  chip.setAttribute("aria-pressed", String(pressed));
}

/**
 * A chip that is an action, not a toggle: never pressed.
 * `modifier` adds a `chip--<modifier>` class for a variant look.
 */
export function actionChip(label: string, onTap: () => void, modifier?: string): HTMLButtonElement {
  return chipButton(label, onTap, { class: modifier ? `chip chip--${modifier}` : "chip" });
}

function chipButton(label: string, onTap: () => void, attributes: Record<string, string>): HTMLButtonElement {
  const button = h("button", { ...attributes, type: "button" }, label);
  button.addEventListener("click", onTap);
  return button;
}

export type ChipStrip = {
  element: HTMLElement;
  /** Scrolls the selected chip into view, only sideways; on its own whenever the strip appears. */
  reveal(): void;
};

/** One row of chips scrolling sideways, up to the edges of the screen. Keep the chips and mark them with `setPressed`, else it scrolls back. */
export function chipStrip(...chips: HTMLElement[]): ChipStrip {
  const element = h("div", { class: "chips chips--strip" }, ...chips);
  const scrollTo = (target: Element | null): void => {
    if (!target || element.clientWidth === 0) return;
    const strip = element.getBoundingClientRect();
    const chip = target.getBoundingClientRect();
    const margin = parseFloat(getComputedStyle(element).paddingLeft);
    if (chip.left < strip.left + margin) element.scrollLeft += chip.left - strip.left - margin;
    else if (chip.right > strip.right - margin) element.scrollLeft += chip.right - strip.right + margin;
  };
  const reveal = (): void => scrollTo(element.querySelector('[aria-pressed="true"]'));
  // The browser leaves a chip cut by the edge as it is. Not on a tap: the chip would move away before the click.
  element.addEventListener("focusin", ({ target }) => {
    if (target instanceof Element && target.matches(":focus-visible")) scrollTo(target);
  });
  // It has no width until it's on the page.
  new ResizeObserver(reveal).observe(element);
  return { element, reveal };
}

/** A wrapping row of chips. */
export function chipRow(...chips: HTMLElement[]): HTMLElement {
  return h("div", { class: "chips" }, ...chips);
}
