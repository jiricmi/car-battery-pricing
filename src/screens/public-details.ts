// The optional details of a Public Session (docs/spec.md §5.1, §5.3),
// shown after "Zaplaceno (Kč)" and shared by the Zápis form and the Session
// editor, like the Doma / Veřejně switch. A new detail is one more input
// here, reading from and writing to its field of `PublicDetailsDraft`.
import { formatPower, formatTyped, RATED_POWER_PICKS, type PublicDetailsDraft } from "../core/index.ts";
import { chip, chipRow } from "../app/chip.ts";
import { h } from "../app/dom.ts";
import { field } from "../app/field.ts";

export type PublicDetailsViewOptions = {
  /** Prefix of the inputs' IDs, e.g. "zapis" or "session". */
  idPrefix: string;
  /** The details as typed so far. */
  details: PublicDetailsDraft;
  /** Called with the whole changed details on every edit. */
  onChange: (details: PublicDetailsDraft) => void;
};

/** The Public Session details inputs (Místo, Výkon stanice), filled from `details`. */
export function publicDetailsView({ idPrefix, details, onChange }: PublicDetailsViewOptions): HTMLElement {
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

  return h(
    "div",
    { class: "public-details" },
    field(placeId, "Místo (nepovinné)", place),
    ratedPowerInput(idPrefix, () => current, change),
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
): HTMLElement {
  const labelId = `${idPrefix}-power-label`;
  const content = h("div");

  const select = (next: Pick<PublicDetailsDraft, "power" | "powerOther">): void => {
    change(next);
    render();
  };

  function render(): void {
    const { power, powerOther } = details();
    const picks = RATED_POWER_PICKS.map((pick) => {
      const selected = !powerOther && power === formatTyped(pick);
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
  return h(
    "div",
    { class: "field", role: "group", "aria-labelledby": labelId },
    h("div", { class: "field__label", id: labelId }, "Výkon stanice"),
    content,
  );
}
