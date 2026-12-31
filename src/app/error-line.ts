import "./error-line.css";
import { h } from "./dom.ts";
import { icon } from "./icon.ts";

export type ErrorLine = {
  element: HTMLElement;
  /** Shows `text`; "" hides the line. */
  show(text: string): void;
};

/** `live`: "polite" for what's wrong while typing, "alert" for something that just failed. */
export function errorLine(live: "polite" | "alert" = "polite"): ErrorLine {
  const element = h("p", { class: "error-line", ...(live === "alert" ? { role: "alert" } : { "aria-live": "polite" }) });
  return {
    element,
    show(text) {
      // Left alone when it stays, so a screen reader doesn't repeat it.
      if (element.textContent === text) return;
      element.replaceChildren(...(text === "" ? [] : [icon("triangle-alert", 20), h("span", {}, text)]));
    },
  };
}
