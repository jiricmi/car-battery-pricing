// The optional details of a Public Session (docs/spec.md §5.1, §5.3),
// shown after "Zaplaceno (Kč)" and shared by the Zápis form and the Session
// editor, like the Doma / Veřejně switch. A new detail is one more input
// here, reading from and writing to its field of `PublicDetailsDraft`.
import type { PublicDetailsDraft } from "../core/index.ts";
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

/** The Public Session details inputs (Místo), filled from `details`. */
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

  return h("div", { class: "public-details" }, field(placeId, "Místo (nepovinné)", place));
}
