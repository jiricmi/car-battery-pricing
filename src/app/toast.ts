import "./toast.css";

export type ToastKind = "info" | "error";

const DURATION_MS: Record<ToastKind, number> = { info: 2500, error: 4500 };

let region: HTMLElement | null = null;

/** Shows a short message above the tab bar, e.g. `showToast("Cena uložena")`. */
export function showToast(message: string, kind: ToastKind = "info"): void {
  region ??= createRegion();
  const toast = document.createElement("div");
  toast.className = `toast toast--${kind}`;
  toast.textContent = message;
  region.append(toast);
  setTimeout(() => toast.remove(), DURATION_MS[kind]);
}

function createRegion(): HTMLElement {
  const element = document.createElement("div");
  element.className = "toast-region";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
  document.body.append(element);
  return element;
}
