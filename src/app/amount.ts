import "./amount.css";
import { h } from "./dom.ts";

/** An amount in the large type, e.g. "≈ 1 251,24 Kč": what follows the comma is half the size. It never breaks. */
export function amount(text: string): HTMLElement {
  const comma = text.search(/,\d/);
  const [whole, rest] = comma === -1 ? [text, ""] : [text.slice(0, comma), text.slice(comma)];
  const element = h("span", { class: "amount" }, whole, rest === "" ? null : h("span", { class: "amount__rest" }, rest));
  // How wide it is in large characters, for a container that shrinks it to fit (session-display.css).
  element.style.setProperty("--amount-length", String(width(whole) + width(rest) / 2));
  return element;
}

/** In characters; a space is about half as wide. */
function width(text: string): number {
  return text.length - (text.match(/\s/g)?.length ?? 0) / 2;
}
