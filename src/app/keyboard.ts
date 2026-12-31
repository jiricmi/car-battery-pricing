// The keyboard open over the app (docs/spec.md §5.1, Keyboard open): marks it
// for the CSS as :root[data-keyboard="open"] and keeps the focused field in
// sight. What changes with it is in the CSS of each component (tab-bar.css,
// pinned.css, session-display.css, button.css).
//
// On Android Capacitor's SystemBars pads the window by the height of the
// keyboard (adjustResize in the manifest), so the WebView, and with it the
// layout viewport, really shrinks: innerHeight, dvh and sticky bars fit above
// the keyboard. There the page's bottom inset is 0 while it's open.
import { keyboardAtStart, nextKeyboard, type Viewport } from "./keyboard-state.ts";

/** Input types without the on-screen keyboard; a date opens a dialog. */
const NOT_TYPED = ["button", "checkbox", "color", "date", "file", "image", "radio", "range", "reset", "submit"];

/** Once, at app start, while the keyboard is still closed. */
export function watchKeyboard(): void {
  const root = document.documentElement;
  let state = keyboardAtStart(viewport());

  const update = (): void => {
    const wasOpen = state.open;
    state = nextKeyboard(state, { ...viewport(), editing: typedField() !== null });
    if (state.open) root.dataset.keyboard = "open";
    else delete root.dataset.keyboard;
    if (state.open || wasOpen) keepFieldInSight();
  };
  window.addEventListener("resize", update);
  document.addEventListener("focusin", update);
  // WebView 139+ also insets the visual viewport for a moment, until the shrunk layout is measured.
  window.visualViewport?.addEventListener("resize", () => state.open && keepFieldInSight());
  // What's wrong with the typed value may make the display higher.
  document.addEventListener("input", () => state.open && keepFieldInSight());
}

function viewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight, screenHeight: window.screen.height };
}

function typedField(): HTMLElement | null {
  const element = document.activeElement;
  if (element instanceof HTMLTextAreaElement) return element;
  return element instanceof HTMLInputElement && !NOT_TYPED.includes(element.type) ? element : null;
}

/** Between the pinned display and what is at the bottom: `scroll-padding` in style.css. */
function keepFieldInSight(): void {
  // Two frames: the first lays the page out and measures the pinned block and the bottom bar.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const input = typedField();
      // With the label and notes when they fit; the input itself in any case.
      input?.closest(".field")?.scrollIntoView({ block: "nearest" });
      input?.scrollIntoView({ block: "nearest" });
    }),
  );
}
