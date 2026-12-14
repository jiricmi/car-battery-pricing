// Destructive actions never use confirm(): the first tap arms the button
// ("Opravdu smazat?"), the second runs the action, and it disarms by itself
// after 4 s (docs/spec.md §2).
import "./two-step-button.css";
import { h } from "./dom.ts";

const CONFIRM_LABEL = "Opravdu smazat?";
const REVERT_AFTER_MS = 4000;

export function twoStepButton(label: string, onConfirm: () => void): HTMLButtonElement {
  const button = h("button", { class: "button button--danger", type: "button" }, label);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function disarm(): void {
    clearTimeout(timer);
    timer = undefined;
    button.textContent = label;
    button.classList.remove("button--armed");
  }

  button.addEventListener("click", () => {
    if (timer === undefined) {
      button.textContent = CONFIRM_LABEL;
      button.classList.add("button--armed");
      timer = setTimeout(disarm, REVERT_AFTER_MS);
      return;
    }
    disarm();
    onConfirm();
  });
  return button;
}
