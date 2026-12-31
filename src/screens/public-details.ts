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
  type PreviewField,
  type PublicDetailsDraft,
} from "../core/index.ts";
import { actionChip, chip, chipRow, chipStrip, setPressed } from "../app/chip.ts";
import { h } from "../app/dom.ts";
import { field, largeField, setInvalid } from "../app/field.ts";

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
  /** Marks the inputs among `fields` as invalid, the others not. */
  showInvalid(fields: readonly PreviewField[]): void;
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
    showInvalid(fields) {
      setInvalid(ratedPower.input, fields.includes("power"));
      setInvalid(duration.input, fields.includes("duration"));
    },
  };
}

/** A part of the view that redraws from the current details. */
type DetailsPart = { element: HTMLElement; render: () => void };
type InputPart = DetailsPart & { input: HTMLInputElement };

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
    const hadFocus = suggestions.contains(document.activeElement);
    render();
    onPrefilled();
    // The chips are redrawn; keep the focus on the tapped one.
    if (hadFocus) suggestions.querySelector("button")?.focus({ preventScroll: true });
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
 * Provozovatel: collapsed to one row of the first Česko chips and
 * "Další… (N)", expanded all of them in groups. Once expanded (by the user,
 * or because the picked Operator is hidden when collapsed) it stays
 * expanded, so nothing jumps; a new view (e.g. after logging) starts
 * collapsed. The chips are only marked, never recreated, so they keep the
 * focus and the row its scroll position.
 */
function operatorField({ idPrefix, doc, details, change, note }: DetailsPartOptions & { doc: Doc }): DetailsPart {
  const groups = operatorGroups(doc);
  const { collapsed, rest, custom, abroad, hiddenCount } = operatorPicker(groups, details());
  const labelId = `${idPrefix}-operator-label`;

  const pick = (option: OperatorOption): void => {
    const picked = isPickedOperator(option, details());
    change({ operator: picked ? "" : option.name, operatorOther: false });
    render();
  };
  const options: { option: OperatorOption; element: HTMLButtonElement }[] = [];
  const optionChips = (group: readonly OperatorOption[]): HTMLButtonElement[] =>
    group.map((option) => {
      const element = chip(option.label, false, () => pick(option));
      options.push({ option, element });
      return element;
    });
  const collapsedChips = optionChips(collapsed);
  const hiddenChips = { rest: optionChips(rest), custom: optionChips(custom), abroad: optionChips(abroad) };

  const otherChip = chip("＋ Jiný…", false, () => {
    change({ operator: "", operatorOther: !details().operatorOther });
    render();
    if (details().operatorOther) other.focus();
  });
  const other = h("input", {
    class: "field__input",
    id: `${idPrefix}-operator-other`,
    type: "text",
    autocomplete: "off",
    placeholder: "název provozovatele",
    "aria-label": "Jiný provozovatel",
    "aria-describedby": note?.id,
  });
  other.addEventListener("input", () => change({ operator: other.value }));

  const more = actionChip(`Další… (${hiddenCount})`, () => {
    expand();
    // "Další…" is gone; go on with the first chip it hid.
    [...hiddenChips.rest, ...hiddenChips.custom, ...hiddenChips.abroad, otherChip][0]?.focus({ preventScroll: true });
  });
  const strip = chipStrip(...collapsedChips, more);
  const list = h("div", { class: "public-details__operators" }, strip.element);
  let expanded = false;

  function expand(): void {
    expanded = true;
    // On screen Česko → Vlastní → Zahraničí → Jiný…
    list.replaceChildren(
      chipGroup("Česko", [...collapsedChips, ...hiddenChips.rest]),
      ...(custom.length > 0 ? [chipGroup("Vlastní", hiddenChips.custom)] : []),
      chipGroup("Zahraničí", hiddenChips.abroad),
      chipGroup(null, [otherChip]),
      other,
    );
  }

  function render(): void {
    const current = details();
    if (!expanded && operatorPicker(groups, current).expanded) expand();
    for (const { option, element } of options) setPressed(element, isPickedOperator(option, current));
    setPressed(otherChip, current.operatorOther);
    other.hidden = !current.operatorOther;
    if (current.operatorOther && other.value !== current.operator) other.value = current.operator;
    if (!expanded) strip.reveal();
  }

  render();
  const element = h(
    "div",
    { class: "field", role: "group", "aria-labelledby": labelId, "aria-describedby": note?.id },
    h("div", { class: "field__label", id: labelId }, "Provozovatel"),
    // Above the chips: under the expanded ones it would be far from the title.
    note?.element,
    list,
  );
  return { element, render };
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
 * Výkon stanice: one row with a chip per quick pick and `jiný` with its own
 * kW field. Tapping the selected chip again clears it.
 */
function ratedPowerInput({ idPrefix, details, change, note }: DetailsPartOptions): InputPart {
  const labelId = `${idPrefix}-power-label`;
  const select = (next: Pick<PublicDetailsDraft, "power" | "powerOther">): void => {
    change(next);
    render();
  };
  const picks = RATED_POWER_PICKS.map((pick) => ({
    pick,
    element: chip(formatPower(pick), false, () =>
      select({ power: isPickedRatedPower(pick, details()) ? "" : formatTyped(pick), powerOther: false }),
    ),
  }));
  const otherChip = chip("jiný", false, () => {
    select({ power: "", powerOther: !details().powerOther });
    if (details().powerOther) input.focus();
  });
  const strip = chipStrip(...picks.map(({ element }) => element), otherChip);

  const input = h("input", {
    class: "field__input",
    id: `${idPrefix}-power`,
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    placeholder: "např. 150",
    "aria-label": "Výkon stanice v kW",
    "aria-describedby": note?.id,
  });
  input.addEventListener("input", () => change({ power: input.value }));
  const other = h("div", { class: "field__with-unit" }, input, h("span", { class: "field__unit" }, "kW"));

  function render(): void {
    const current = details();
    for (const { pick, element } of picks) setPressed(element, isPickedRatedPower(pick, current));
    setPressed(otherChip, current.powerOther);
    other.hidden = !current.powerOther;
    const typed = current.powerOther ? current.power : "";
    if (input.value !== typed) input.value = typed;
    strip.reveal();
  }

  render();
  const element = h(
    "div",
    { class: "field", role: "group", "aria-labelledby": labelId, "aria-describedby": note?.id },
    h("div", { class: "field__label", id: labelId }, "Výkon stanice"),
    strip.element,
    other,
    note?.element,
  );
  return { element, render, input };
}

/** Doba: a text field, as the decimal keyboard has no colon. */
function durationInput({ idPrefix, details, change, note }: DetailsPartOptions): InputPart {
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
  return { element: largeField(id, "Doba (nepovinné)", input, note?.element ?? null), render, input };
}

/** "Nabito (kWh)" and Doba side by side. */
export function besideKwh(kwh: HTMLElement, duration: HTMLElement): HTMLElement {
  return h("div", { class: "public-details__kwh-row" }, kwh, duration);
}
