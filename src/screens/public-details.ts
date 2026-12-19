// The optional details of a Public Session (docs/spec.md §5.1, §5.3),
// shown after "Zaplaceno (Kč)" and shared by the Zápis form and the Session
// editor, like the Doma / Veřejně switch. A new detail is one more input
// here, reading from and writing to its field of `PublicDetailsDraft`.
import "./public-details.css";
import {
  isPickedOperator,
  operatorGroups,
  operatorPicker,
  type Doc,
  type OperatorOption,
  type PublicDetailsDraft,
} from "../core/index.ts";
import { h } from "../app/dom.ts";
import { field } from "../app/field.ts";

export type PublicDetailsViewOptions = {
  /** Prefix of the inputs' IDs, e.g. "zapis" or "session". */
  idPrefix: string;
  /** The document, for the Operators ordered by use (all Sessions). */
  doc: Doc;
  /** The details as typed so far. */
  details: PublicDetailsDraft;
  /** Called with the whole changed details on every edit. */
  onChange: (details: PublicDetailsDraft) => void;
};

/** The Public Session details inputs (Místo, Provozovatel), filled from `details`. */
export function publicDetailsView({ idPrefix, doc, details, onChange }: PublicDetailsViewOptions): HTMLElement {
  let current = details;
  const change = (next: Partial<PublicDetailsDraft>): void => {
    current = { ...current, ...next };
    onChange(current);
  };

  const placeId = `${idPrefix}-place`;
  const place = h("input", {
    class: "field__input",
    id: placeId,
    type: "text",
    autocomplete: "off",
    placeholder: "např. Humpolec, Shell u D1",
    value: current.place,
  });
  place.addEventListener("input", () => change({ place: place.value }));

  const operator = operatorField(idPrefix, doc, () => current, change);

  return h("div", { class: "public-details" }, field(placeId, "Místo (nepovinné)", place), operator);
}

/**
 * Provozovatel: chips in groups, collapsed to the first Česko ones and
 * "Další… (N)". Once expanded (by the user, or because the picked Operator
 * is hidden when collapsed) it stays expanded, so nothing jumps; a new view
 * (e.g. after logging) starts collapsed.
 */
function operatorField(
  idPrefix: string,
  doc: Doc,
  details: () => PublicDetailsDraft,
  change: (next: Partial<PublicDetailsDraft>) => void,
): HTMLElement {
  const groups = operatorGroups(doc);
  const labelId = `${idPrefix}-operator-label`;
  const otherId = `${idPrefix}-operator-other`;
  const box = h("div", { class: "field public-details__operator", role: "group", "aria-labelledby": labelId });
  let expanded = false;

  const pick = (option: OperatorOption): void => {
    const picked = isPickedOperator(option, details());
    change({ operator: picked ? "" : option.name, operatorOther: false });
    render();
  };
  const toggleOther = (): void => {
    change({ operator: "", operatorOther: !details().operatorOther });
    render();
    if (details().operatorOther) document.getElementById(otherId)?.focus();
  };
  const optionChip = (option: OperatorOption): HTMLElement =>
    chip(option.label, isPickedOperator(option, details()), () => pick(option));

  function render(): void {
    const current = details();
    const picker = operatorPicker(groups, current);
    expanded ||= picker.expanded;
    const czech = picker.collapsed.map(optionChip);
    if (expanded) czech.push(...picker.rest.map(optionChip));
    else
      czech.push(
        chip(`Další… (${picker.hiddenCount})`, null, () => {
          expanded = true;
          render();
        }, "chip--more"),
      );

    const other = h("input", {
      class: "field__input",
      id: otherId,
      type: "text",
      autocomplete: "off",
      placeholder: "název provozovatele",
      "aria-label": "Jiný provozovatel",
      value: current.operator,
    });
    other.addEventListener("input", () => change({ operator: other.value }));

    // On screen Česko → Vlastní → Zahraničí → Jiný…, so expanding only adds below.
    const parts: (HTMLElement | null)[] = [
      h("p", { class: "field__label", id: labelId }, "Provozovatel"),
      chipGroup("Česko", czech),
      expanded && picker.custom.length > 0 ? chipGroup("Vlastní", picker.custom.map(optionChip)) : null,
      expanded ? chipGroup("Zahraničí", picker.abroad.map(optionChip)) : null,
      expanded ? chipGroup(null, [chip("＋ Jiný…", current.operatorOther, toggleOther)]) : null,
      expanded && current.operatorOther ? other : null,
    ];
    box.replaceChildren(...parts.filter((part) => part !== null));
  }

  render();
  return box;
}

/** A titled group of chips. */
function chipGroup(title: string | null, chips: HTMLElement[]): HTMLElement {
  return h(
    "div",
    { class: "chip-group" },
    title === null ? null : h("p", { class: "chip-group__title" }, title),
    h("div", { class: "chips" }, ...chips),
  );
}

/** A chip button; `pressed` null = an action, not a toggle. */
function chip(label: string, pressed: boolean | null, onClick: () => void, modifier = ""): HTMLElement {
  const button = h(
    "button",
    {
      type: "button",
      class: modifier === "" ? "chip" : `chip ${modifier}`,
      "aria-pressed": pressed === null ? undefined : String(pressed),
    },
    label,
  );
  button.addEventListener("click", onClick);
  return button;
}
