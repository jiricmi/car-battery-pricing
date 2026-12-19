// PROTOTYPE (throwaway, never merge): floating bar cycling `?variant=`.
// Dev server only; see the Zápis Home / Public prototype.
import { h } from "./dom.ts";

export type PrototypeVariant = { key: string; name: string };

let keyHandler: ((event: KeyboardEvent) => void) | null = null;

/** The current `?variant=` key, or null when no prototype is requested (or not in dev). */
export function prototypeVariant(): string | null {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(location.search).get("variant");
}

/** Fixed bottom-centre pill: ← "B (name)" →. Also ← / → keys outside inputs. */
export function prototypeSwitcher(
  variants: readonly PrototypeVariant[],
  current: string,
  onChange: () => void,
  param = "variant",
): HTMLElement {
  const index = Math.max(0, variants.findIndex((variant) => variant.key === current));
  const go = (step: number): void => {
    const next = variants[(index + step + variants.length) % variants.length];
    if (!next) return;
    const url = new URL(location.href);
    url.searchParams.set(param, next.key);
    history.replaceState(null, "", url);
    onChange();
  };

  if (keyHandler) document.removeEventListener("keydown", keyHandler);
  keyHandler = (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  };
  document.addEventListener("keydown", keyHandler);

  const prev = h("button", { type: "button", style: BUTTON, "aria-label": "Předchozí varianta" }, "←");
  const next = h("button", { type: "button", style: BUTTON, "aria-label": "Další varianta" }, "→");
  prev.addEventListener("click", () => go(-1));
  next.addEventListener("click", () => go(1));
  const variant = variants[index];
  return h(
    "div",
    { style: BAR },
    prev,
    h("span", { style: "padding:0 8px;white-space:nowrap" }, `${variant?.key} (${variant?.name})`),
    next,
  );
}

const BAR =
  "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--tab-bar-height) + var(--inset-bottom) + 64px);" +
  "z-index:100;display:flex;align-items:center;gap:4px;padding:4px;border-radius:999px;" +
  "background:#ff2d95;color:#fff;font:600 14px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.35)";
const BUTTON = "width:36px;height:36px;border:0;border-radius:50%;background:rgba(255,255,255,.2);color:#fff;cursor:pointer";

/** `?tab=` to open on start (e.g. `mesice`), dev server only. */
export function prototypeTab(): string | null {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(location.search).get("tab");
}

/** `?editor=` key for the Session editor prototype (ticket #52), dev server only. */
export function prototypeEditor(): string | null {
  if (!import.meta.env.DEV) return null;
  return new URLSearchParams(location.search).get("editor");
}
