// Quick-pick chips (`chip.css`): a toggle button per option in a wrapping
// row, e.g. Výkon stanice "22 kW", "50 kW", …, "jiný". A chip only reports
// the tap; the caller decides what is selected and redraws.
import "./chip.css";
import { h } from "./dom.ts";

/**
 * One chip: a toggle button, `pressed` when its option is selected.
 * `modifier` adds a `chip--<modifier>` class for a variant look.
 */
export function chip(label: string, pressed: boolean, onTap: () => void, modifier?: string): HTMLButtonElement {
  const button = h(
    "button",
    { class: modifier ? `chip chip--${modifier}` : "chip", type: "button", "aria-pressed": String(pressed) },
    label,
  );
  button.addEventListener("click", onTap);
  return button;
}

/** A wrapping row of chips. */
export function chipRow(...chips: HTMLElement[]): HTMLElement {
  return h("div", { class: "chips" }, ...chips);
}
