import "./toast.css";
import { h } from "./dom.ts";
import { icon } from "./icon.ts";

export type ToastKind = "info" | "error";

const DURATION_MS: Record<ToastKind, number> = { info: 2500, error: 4500 };

let region: HTMLElement | null = null;

/** Shows a short message above the tab bar or the dock, e.g. `showToast("Cena uložena")`. */
export function showToast(message: string, kind: ToastKind = "info"): void {
  region ??= createRegion();
  const toast = h(
    "div",
    { class: `toast toast--${kind}` },
    icon(kind === "error" ? "circle-alert" : "check", 20),
    h("span", {}, message),
  );
  region.append(toast);
  setTimeout(() => toast.remove(), DURATION_MS[kind]);
}

function createRegion(): HTMLElement {
  const element = h("div", { class: "toast-region", role: "status", "aria-live": "polite" });
  document.body.append(element);
  return element;
}
