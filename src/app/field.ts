import { h } from "./dom.ts";

/**
 * A labelled form field (`forms.css`): the label for `id`, the input with
 * that ID, then any extra content such as its error line.
 */
export function field(id: string, label: string, input: HTMLElement, ...extra: (Node | null)[]): HTMLElement {
  return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), input, ...extra);
}
