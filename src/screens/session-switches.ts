// The Doma / Veřejně switch and the mode switch on top of a Session form,
// shared by the Zápis form and the Session editor.
import "./session-switches.css";
import { SESSION_KINDS, SESSION_MODES, type SessionKind, type SessionMode } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { icon, type IconName } from "../app/icon.ts";

/** The icon of each kind, always next to its label. */
export const KIND_ICONS: Readonly<Record<SessionKind, IconName>> = { home: "house", public: "ev-charger" };

export type SessionSwitches = {
  /** Belongs into the pinned display (`sessionDisplay`), which the selected half opens into. */
  kindSwitch: HTMLElement;
  modeSwitch: HTMLElement;
  /** Marks the active kind and mode; the mode switch shows for Home only. */
  show(kind: SessionKind, mode: SessionMode): void;
};

/** The switches; tapping an option calls `onKind` / `onMode`, then the caller calls `show`. */
export function sessionSwitches(onKind: (kind: SessionKind) => void, onMode: (mode: SessionMode) => void): SessionSwitches {
  const kinds = switchGroup("kind-switch", "Druh nabíjení", SESSION_KINDS.map(({ kind, label }) => ({ value: kind, label, icon: KIND_ICONS[kind] })), onKind);
  // The word joiners keep "od–do" on one line.
  const modes = switchGroup("mode-switch", "Způsob zápisu", SESSION_MODES.map(({ mode, label }) => ({ value: mode, label: label.replace("–", "\u2060–\u2060") })), onMode);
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
  options: readonly { value: Value; label: string; icon?: IconName }[],
  onSelect: (value: Value) => void,
): { element: HTMLElement; check(value: Value): void } {
  const buttons = options.map((option) => {
    const button = h("button", { class: `${className}__option`, type: "button", role: "radio" }, option.icon ? icon(option.icon, 20) : null, option.label);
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
