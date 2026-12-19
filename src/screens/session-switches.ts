// The Doma / Veřejně switch and the mode switch on top of a Session form,
// shared by the Zápis form and the Session editor.
import { SESSION_KINDS, SESSION_MODES, type SessionKind, type SessionMode } from "../core/index.ts";
import { h } from "../app/dom.ts";

export type SessionSwitches = {
  kindSwitch: HTMLElement;
  modeSwitch: HTMLElement;
  /** Marks the active kind and mode; the mode switch shows for Home only. */
  show(kind: SessionKind, mode: SessionMode): void;
};

/** The switches; tapping an option calls `onKind` / `onMode`, then the caller calls `show`. */
export function sessionSwitches(onKind: (kind: SessionKind) => void, onMode: (mode: SessionMode) => void): SessionSwitches {
  const kinds = switchGroup("mode-switch mode-switch--kinds", "Druh nabíjení", SESSION_KINDS.map(({ kind, label }) => ({ value: kind, label })), onKind);
  const modes = switchGroup("mode-switch", "Způsob zápisu", SESSION_MODES.map(({ mode, label }) => ({ value: mode, label })), onMode);
  return {
    kindSwitch: kinds.element,
    modeSwitch: modes.element,
    show(kind, mode) {
      kinds.check(kind);
      modes.check(mode);
      modes.element.hidden = kind !== "home";
    },
  };
}

/** A radio group of buttons; `check` marks the option with `value`. */
function switchGroup<Value extends string>(
  className: string,
  label: string,
  options: readonly { value: Value; label: string }[],
  onSelect: (value: Value) => void,
): { element: HTMLElement; check(value: Value): void } {
  const buttons = options.map((option) => {
    const button = h("button", { class: "mode-switch__option", type: "button", role: "radio" }, option.label);
    button.addEventListener("click", () => onSelect(option.value));
    return button;
  });
  return {
    element: h("div", { class: className, role: "radiogroup", "aria-label": label }, ...buttons),
    check(value) {
      buttons.forEach((button, index) => button.setAttribute("aria-checked", String(options[index]?.value === value)));
    },
  };
}
