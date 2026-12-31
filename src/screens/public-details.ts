// The optional details of a Public Session (docs/spec.md §5.1, §5.3),
// shared by the Zápis form and the Session editor, like the Doma / Veřejně
// switch; Doba goes next to "Nabito (kWh)". Each detail is an input here that
// reads from and writes to its field of `PublicDetailsDraft`; what its
// chips show picked, suggest or prefill is decided in core.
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
import { actionChip, chip, chipRow } from "../app/chip.ts";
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
  /** A note to place under each detail's input; `id` is its text's, describing the input. */
  notes?: Record<PublicDetail, DetailNote>;
};

export type PublicDetail = "place" | "operator" | "power" | "duration";

export type DetailNote = { element: HTMLElement; id: string };

export type PublicDetailsView = {
  element: HTMLElement;
  /** Doba, which the form places next to "Nabito (kWh)" (`besideKwh`). */
  duration: HTMLElement;
  /** Shows details changed from outside; inputs whose value stays aren't touched. */
  show(details: PublicDetailsDraft): void;
};

/** The Public Session details inputs (Místo, Provozovatel, Výkon stanice, Doba), filled from `details`. */
export function publicDetailsView({ idPrefix, doc, details, onChange, notes }: PublicDetailsViewOptions): PublicDetailsView {
  let current = details;
  const change = (next: Partial<PublicDetailsDraft>): void => {
    current = { ...current, ...next };
    onChange(current);
  };

  const shared = { idPrefix, details: () => current, change };
  const operator = operatorField({ ...shared, doc, note: notes?.operator });
  const ratedPower = ratedPowerInput({ ...shared, note: notes?.power });
  const duration = durationInput({ ...shared, note: notes?.duration });
  // A tapped Place may prefill the Operator and Rated power.
  const onPrefilled = (): void => {
    operator.render();
    ratedPower.render();
  };
  const place = placeInput({ ...shared, doc, onPrefilled, note: notes?.place });

  return {
    element: h("div", { class: "public-details" }, place.element, operator.element, ratedPower.element),
    duration: duration.element,
    show(next) {
      const before = current;
      current = next;
      if (next.place !== before.place) place.render();
      if (next.operator !== before.operator || next.operatorOther !== before.operatorOther) operator.render();
      if (next.power !== before.power || next.powerOther !== before.powerOther) ratedPower.render();
      if (next.duration !== before.duration) duration.render();
    },
  };
}

/** A part of the view that redraws from the current details. */
type DetailsPart = { element: HTMLElement; render: () => void };

type DetailsPartOptions = {
  idPrefix: string;
  /** The current details. */
  details: () => PublicDetailsDraft;
  change: (next: Partial<PublicDetailsDraft>) => void;
  note: DetailNote | undefined;
};

/**
 * Místo: a text field and under it up to 3 Places from history (with nothing
 * typed the most used, while typing the matching ones). Tapping one fills
 * it in and prefills the empty Operator and Rated power; typing alone
 * never prefills. Only the chips redraw while typing, so the field keeps
 * its focus.
 */
function placeInput({
  idPrefix,
  doc,
  details,
  change,
  onPrefilled,
  note,
}: DetailsPartOptions & { doc: Doc; onPrefilled: () => void }): DetailsPart {
  const placeId = `${idPrefix}-place`;
  const input = h("input", {
    class: "field__input",
    id: placeId,
    type: "text",
    autocomplete: "off",
    placeholder: "např. Humpolec, Shell u D1",
    "aria-describedby": note?.id,
  });
  const suggestions = h("div");

  const pick = (place: string): void => {
    // First the Place alone: it may clear what came from another one's history (Zápis), then prefill what's empty.
    change({ place });
    change(prefillFromPlace(doc, place, details()));
    render();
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

  function render(): void {
    input.value = details().place;
    renderSuggestions();
  }

  render();
  return { element: field(placeId, "Místo (nepovinné)", input, note?.element ?? null, suggestions), render };
}

/**
 * Provozovatel: chips in groups, collapsed to the first Česko ones and
 * "Další… (N)". Once expanded (by the user, or because the picked Operator
 * is hidden when collapsed) it stays expanded, so nothing jumps; a new view
 * (e.g. after logging) starts collapsed.
 */
function operatorField({ idPrefix, doc, details, change, note }: DetailsPartOptions & { doc: Doc }): DetailsPart {
  const groups = operatorGroups(doc);
  const labelId = `${idPrefix}-operator-label`;
  const otherId = `${idPrefix}-operator-other`;
  const box = h("div", {
    class: "field public-details__operator",
    role: "group",
    "aria-labelledby": labelId,
    "aria-describedby": note?.id,
  });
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
      "aria-describedby": note?.id,
      value: current.operator,
    });
    other.addEventListener("input", () => change({ operator: other.value }));

    // On screen Česko → Vlastní → Zahraničí → Jiný…, so expanding only adds below.
    const parts: (HTMLElement | null)[] = [
      h("div", { class: "field__label", id: labelId }, "Provozovatel"),
      // Above the chips: under them it would be far from the title.
      note?.element ?? null,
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
function ratedPowerInput({ idPrefix, details, change, note }: DetailsPartOptions): DetailsPart {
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
      "aria-describedby": note?.id,
      value: details().power,
    });
    input.addEventListener("input", () => change({ power: input.value }));
    return h("div", { class: "field__with-unit" }, input, h("span", { class: "field__unit" }, "kW"));
  }

  render();
  const element = h(
    "div",
    { class: "field", role: "group", "aria-labelledby": labelId, "aria-describedby": note?.id },
    h("div", { class: "field__label", id: labelId }, "Výkon stanice"),
    content,
    note?.element,
  );
  return { element, render };
}

/** Doba: a text field, as the decimal keyboard has no colon. */
function durationInput({ idPrefix, details, change, note }: DetailsPartOptions): DetailsPart {
  const id = `${idPrefix}-duration`;
  const input = h("input", {
    class: "field__input",
    id,
    type: "text",
    autocomplete: "off",
    placeholder: "např. 34 nebo 1:55",
    "aria-describedby": note?.id,
  });
  input.addEventListener("input", () => change({ duration: input.value }));
  const render = (): void => {
    input.value = details().duration;
  };
  render();
  return { element: field(id, "Doba (nepovinné)", input, note?.element ?? null), render };
}

/** "Nabito (kWh)" and Doba side by side. */
export function besideKwh(kwh: HTMLElement, duration: HTMLElement): HTMLElement {
  return h("div", { class: "public-details__kwh-row" }, kwh, duration);
}
