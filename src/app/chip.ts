// Quick-pick chips (`chip.css`): a toggle button per option in a wrapping
// row, e.g. Výkon stanice "22 kW", "50 kW", …, "jiný"; and action chips
// that only do something when tapped, e.g. a Place from history. A chip
// only reports the tap; the caller decides what is selected and redraws.
import "./chip.css";
import { h } from "./dom.ts";

/** One chip: a toggle button, `pressed` when its option is selected. */
export function chip(label: string, pressed: boolean, onTap: () => void): HTMLButtonElement {
  return chipButton(label, onTap, { class: "chip", "aria-pressed": String(pressed) });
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

/** A wrapping row of chips. */
export function chipRow(...chips: HTMLElement[]): HTMLElement {
  return h("div", { class: "chips" }, ...chips);
}
