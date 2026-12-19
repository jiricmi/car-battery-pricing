// The optional details of a Public Session (docs/spec.md §5.1, §5.3),
// shown after "Zaplaceno (Kč)" and shared by the Zápis form and the Session
// editor, like the Doma / Veřejně switch. A new detail is one more input
// here, reading from and writing to its field of `PublicDetailsDraft`.
import "./public-details.css";
import {
  formatPower,
  formatTyped,
  isPickedOperator,
  isPickedRatedPower,
  operatorGroups,
  operatorPicker,
  placeSuggestions,
  prefillFromPlace,
  RATED_POWER_PICKS,
  type Doc,
  type OperatorOption,
  type PublicDetailsDraft,
} from "../core/index.ts";
import { chip, chipRow } from "../app/chip.ts";
import { h } from "../app/dom.ts";
import { field } from "../app/field.ts";

export type PublicDetailsViewOptions = {
  /** Prefix of the inputs' IDs, e.g. "zapis" or "session". */
  idPrefix: string;
  /** The document, for the Places and Operators ordered by use (all Sessions). */
  doc: Doc;
  /** The details as typed so far. */
  details: PublicDetailsDraft;
  /** Called with the whole changed details on every edit. */
  onChange: (details: PublicDetailsDraft) => void;
};

/** The Public Session details inputs (Místo, Provozovatel, Výkon stanice), filled from `details`. */
export function publicDetailsView({ idPrefix, doc, details, onChange }: PublicDetailsViewOptions): HTMLElement {
  let current = details;
  const change = (next: Partial<PublicDetailsDraft>): void => {
    current = { ...current, ...next };
    onChange(current);
  };

  const operator = operatorField(idPrefix, doc, () => current, change);
  const ratedPower = ratedPowerInput(idPrefix, () => current, change);
  // A tapped Place may prefill the Operator and Rated power.
  const place = placeInput(idPrefix, doc, () => current, change, () => {
    operator.render();
    ratedPower.render();
  });

  return h("div", { class: "public-details" }, place, operator.element, ratedPower.element);
}

/** A part of the view that redraws from the current details. */
type DetailsPart = { element: HTMLElement; render: () => void };

/**
 * Místo: a text field and under it up to 3 Places from history (with nothing
 * typed the most used, while typing the matching ones). Tapping one fills
 * it in and prefills the empty Operator and Rated power; typing alone
 * never prefills. Only the chips redraw while typing, so the field keeps
 * its focus.
 */
function placeInput(
  idPrefix: string,
  doc: Doc,
  details: () => PublicDetailsDraft,
  change: (next: Partial<PublicDetailsDraft>) => void,
  onPrefilled: () => void,
): HTMLElement {
  const placeId = `${idPrefix}-place`;
  const input = h("input", {
    class: "field__input",
    id: placeId,
    type: "text",
    autocomplete: "off",
    placeholder: "např. Humpolec, Shell u D1",
    value: details().place,
  });
  const suggestions = h("div");

  const pick = (place: string): void => {
    change(prefillFromPlace(doc, place, details()));
    input.value = place;
    renderSuggestions();
    onPrefilled();
  };

  function renderSuggestions(): void {
    const places = placeSuggestions(doc, details().place);
    const chips = places.map((place) => actionChip(place, () => pick(place), "place"));
    suggestions.replaceChildren(...(chips.length > 0 ? [chipRow(...chips)] : []));
  }

  input.addEventListener("input", () => {
    change({ place: input.value });
    renderSuggestions();
  });

  renderSuggestions();
  return field(placeId, "Místo (nepovinné)", input, suggestions);
}

/** A chip that is an action, not a toggle (a Place from history, "Další… (N)"). */
function actionChip(label: string, onTap: () => void, modifier: string): HTMLElement {
  const button = chip(label, false, onTap, modifier);
  button.removeAttribute("aria-pressed");
  return button;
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
): DetailsPart {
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
        actionChip(`Další… (${picker.hiddenCount})`, () => {
          expanded = true;
          render();
        }, "more"),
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
      h("div", { class: "field__label", id: labelId }, "Provozovatel"),
      chipGroup("Česko", czech),
      expanded && picker.custom.length > 0 ? chipGroup("Vlastní", picker.custom.map(optionChip)) : null,
      expanded ? chipGroup("Zahraničí", picker.abroad.map(optionChip)) : null,
      expanded ? chipGroup(null, [chip("＋ Jiný…", current.operatorOther, toggleOther)]) : null,
      expanded && current.operatorOther ? other : null,
    ];
    box.replaceChildren(...parts.filter((part) => part !== null));
  }

  render();
  return { element: box, render };
}

/** A titled group of chips. */
function chipGroup(title: string | null, chips: HTMLElement[]): HTMLElement {
  return h(
    "div",
    { class: "chip-group" },
    title === null ? null : h("p", { class: "chip-group__title" }, title),
    chipRow(...chips),
  );
}


/**
 * Výkon stanice: a chip per quick pick and `jiný` with its own kW field.
 * Tapping the selected chip again clears it. Only the chips redraw, so the
 * other inputs keep their focus.
 */
function ratedPowerInput(
  idPrefix: string,
  details: () => PublicDetailsDraft,
  change: (next: Partial<PublicDetailsDraft>) => void,
): DetailsPart {
  const labelId = `${idPrefix}-power-label`;
  const content = h("div");

  const select = (next: Pick<PublicDetailsDraft, "power" | "powerOther">): void => {
    change(next);
    render();
  };

  function render(): void {
    const { powerOther } = details();
    const picks = RATED_POWER_PICKS.map((pick) => {
      const selected = isPickedRatedPower(pick, details());
      return chip(formatPower(pick), selected, () =>
        select(selected ? { power: "", powerOther: false } : { power: formatTyped(pick), powerOther: false }),
      );
    });
    const other = chip("jiný", powerOther, () => {
      select(powerOther ? { power: "", powerOther: false } : { power: "", powerOther: true });
      if (!powerOther) content.querySelector("input")?.focus();
    });
    content.replaceChildren(chipRow(...picks, other), powerOther ? otherField() : "");
  }

  function otherField(): HTMLElement {
    const input = h("input", {
      class: "field__input",
      id: `${idPrefix}-power`,
      type: "text",
      inputmode: "decimal",
      autocomplete: "off",
      placeholder: "např. 150",
      "aria-label": "Výkon stanice v kW",
      value: details().power,
    });
    input.addEventListener("input", () => change({ power: input.value }));
    return h("div", { class: "field__with-unit" }, input, h("span", { class: "field__unit" }, "kW"));
  }

  render();
  const element = h(
    "div",
    { class: "field", role: "group", "aria-labelledby": labelId },
    h("div", { class: "field__label", id: labelId }, "Výkon stanice"),
    content,
  );
  return { element, render };
}
