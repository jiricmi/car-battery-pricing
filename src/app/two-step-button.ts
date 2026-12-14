import "./two-step-button.css";
import { h } from "./dom.ts";

export type TwoStepButtonOptions = {
  /** The resting label, e.g. "Zrušit platbu", "Smazat nabíjení". */
  label: string;
  /** Run on the second tap. While a returned promise is pending the button is disabled. */
  onConfirm(): void | Promise<void>;
  /** Shown after the first tap. */
  confirmLabel?: string;
  /** Extra classes, e.g. to stretch the button full width. */
  className?: string;
};

/** How long the button waits for the second tap before reverting. */
export const TWO_STEP_TIMEOUT_MS = 4000;

/**
 * A destructive action that needs two taps, instead of `confirm()`
 * (docs/spec.md §2): the first tap changes the text to "Opravdu smazat?",
 * the second runs `onConfirm`; without it the button reverts after 4 s.
 *
 * The caller may set `disabled` on the returned button, e.g. for a Car
 * that can't be deleted.
 */
export function twoStepButton({
  label,
  onConfirm,
  confirmLabel = "Opravdu smazat?",
  className,
}: TwoStepButtonOptions): HTMLButtonElement {
  const button = h("button", { class: ["button", "two-step", className].filter(Boolean).join(" "), type: "button" }, label);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function disarm(): void {
    clearTimeout(timer);
    timer = undefined;
    button.textContent = label;
    button.removeAttribute("data-armed");
  }

  button.addEventListener("click", async () => {
    if (timer === undefined) {
      button.textContent = confirmLabel;
      button.setAttribute("data-armed", "");
      timer = setTimeout(disarm, TWO_STEP_TIMEOUT_MS);
      return;
    }
    disarm();
    button.disabled = true;
    try {
      await onConfirm();
    } finally {
      // The screen usually re-renders on success, replacing this button.
      button.disabled = false;
    }
  });

  return button;
}
