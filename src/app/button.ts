import "./button.css";
import { h } from "./dom.ts";

/** Primary: the screen's main action, full width. Link: an action inside a text. */
export type ButtonLook = "primary" | "secondary" | "link";

const CLASSES: Record<ButtonLook, string> = {
  primary: "button button--primary",
  secondary: "button",
  link: "link",
};

/** A button; the caller listens to its clicks (`type` is "button", a form's submit button sets it). */
export function button(label: string, look: ButtonLook = "secondary"): HTMLButtonElement {
  return h("button", { class: CLASSES[look], type: "button" }, label);
}

/** Buttons next to each other, wrapping when they don't fit. */
export function buttonRow(...buttons: (HTMLElement | null)[]): HTMLElement {
  return h("div", { class: "button-row" }, ...buttons);
}

/** Buttons under each other, all full width. */
export function buttonStack(...buttons: (HTMLElement | null)[]): HTMLElement {
  return h("div", { class: "button-stack" }, ...buttons);
}
