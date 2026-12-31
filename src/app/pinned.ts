// What stays on top while a screen scrolls, e.g. the display of a Session
// form. Its height is kept in --pinned-height, for scrolling to stay below it.
import "./pinned.css";
import { h, type Child } from "./dom.ts";

const observer = new ResizeObserver(() => {
  const pinned = document.querySelector<HTMLElement>(".pinned");
  // It may scroll with the form while the keyboard is open (pinned.css).
  const height = pinned && getComputedStyle(pinned).position === "sticky" ? pinned.offsetHeight : 0;
  document.documentElement.style.setProperty("--pinned-height", `${height}px`);
});

/** Pinned under the status bar as long as its parent is on screen; full width, its content within the screen margin. */
export function pinned(...children: Child[]): HTMLElement {
  const element = h("div", { class: "pinned" }, ...children);
  observer.observe(element);
  return element;
}
