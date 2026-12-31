// Prostoj (docs/spec.md §5.1, §5.3), shared by the Zápis form and the
// Session editor: a chip until it's wanted, then a text field. When it is
// there and its hint are decided in core (`idleField`).
import type { IdleField } from "../core/index.ts";
import { actionChip, chipRow } from "../app/chip.ts";
import { h } from "../app/dom.ts";
import { field, setInvalid } from "../app/field.ts";

export type IdleFieldView = {
  element: HTMLElement;
  /** Shows the field with `value`, `invalid` in red; `null` hides it. */
  show(state: IdleField | null, value: string, invalid?: boolean): void;
};

/** `onChange` gets the text typed, "" when the field was just opened. */
export function idleFieldView(idPrefix: string, onChange: (idle: string) => void): IdleFieldView {
  const id = `${idPrefix}-idle`;
  const input = h("input", {
    class: "field__input",
    id,
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    placeholder: "např. 40",
    "aria-describedby": `${id}-hint`,
  });
  input.addEventListener("input", () => onChange(input.value));
  const hint = h("p", { class: "field__hint", id: `${id}-hint` });
  const opened = field(id, "Prostoj (Kč, nepovinné)", input, hint);
  const open = actionChip(
    "＋ Přidat prostoj (Kč)",
    () => {
      onChange("");
      input.focus();
    },
    "more",
  );
  const closed = h("div", { class: "field" }, chipRow(open));
  const element = h("div", {}, closed, opened);

  return {
    element,
    show(state, value, invalid = false) {
      element.hidden = state === null;
      if (state === null) return;
      closed.hidden = state.open;
      opened.hidden = !state.open;
      if (input.value !== value) input.value = value;
      setInvalid(input, invalid);
      hint.textContent = state.hint ?? "";
      hint.hidden = state.hint === null;
    },
  };
}
