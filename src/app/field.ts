import "./field.css";
import { h, type Attributes } from "./dom.ts";

/**
 * A labelled form field: the label for `id`, the input with that ID (class
 * `field__input`), then any extra content such as its hint or error line.
 */
export function field(id: string, label: string, input: HTMLElement, ...extra: (Node | null)[]): HTMLElement {
  return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), input, ...extra);
}

/** The large variant, for the values that make the result. */
export function largeField(...args: Parameters<typeof field>): HTMLElement {
  const element = field(...args);
  element.classList.add("field--large");
  return element;
}

/** A text input for a field; `attributes` add its value, placeholder, `inputmode`, … */
export function textInput(id: string, attributes: Attributes = {}): HTMLInputElement {
  return h("input", { class: "field__input", id, type: "text", autocomplete: "off", ...attributes });
}

/** Leaves an input that already shows `value` alone, so typing in it goes on undisturbed. */
export function setValue(input: HTMLInputElement, value: string): void {
  if (input.value !== value) input.value = value;
}

/** Shows the input as invalid, but an empty one never: nothing is wrong with it yet. */
export function setInvalid(input: HTMLInputElement, invalid: boolean): void {
  if (invalid && input.value !== "") input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}
