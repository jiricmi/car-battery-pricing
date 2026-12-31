// The Price band cards of a Public Session (docs/spec.md §5.1): one tap
// picks the band the amount is worked out from. What they show, which one
// is selected and what is missing is decided in core (`bandCards`).
import "./band-cards.css";
import type { BandCard, BandCards } from "../core/index.ts";
import { actionChip, chipRow } from "../app/chip.ts";
import { h, unbroken } from "../app/dom.ts";

export type BandCardsViewOptions = {
  /** A card was tapped. */
  onPick: (band: string) => void;
  /** The free minutes were tapped; `duration` as typed into Doba. */
  onDuration: (duration: string) => void;
};

export type BandCardsView = {
  element: HTMLElement;
  /** Shows the cards; `null` hides them. `said`: what the display already says, not repeated in the hint. */
  show(cards: BandCards | null, said?: string | null): void;
};

export function bandCardsView({ onPick, onDuration }: BandCardsViewOptions): BandCardsView {
  const title = h("div", { class: "field__label", id: "band-cards-title" });
  const list = h("div", { class: "band-cards__list" });
  const hint = h("p", { class: "field__hint", "aria-live": "polite" });
  const chips = h("div");
  const element = h("div", { class: "field band-cards", role: "group", "aria-labelledby": title.id }, title, list, hint, chips);

  function cardButton({ band, selected, amount, terms, over }: BandCard): HTMLElement {
    const button = h(
      "button",
      { class: "band-card", type: "button", "aria-pressed": String(selected) },
      h("span", { class: "band-card__name" }, band),
      h("span", { class: "band-card__amount" }, amount),
      h("span", { class: "band-card__terms" }, unbroken(terms)),
      over === null ? null : h("span", { class: "band-card__terms band-card__terms--over" }, unbroken(over)),
    );
    button.addEventListener("click", () => onPick(band));
    return button;
  }

  return {
    element,
    show(cards, said = null) {
      const text = cards === null || cards.hint === said ? "" : (cards.hint ?? "");
      element.hidden = cards === null || (cards.cards.length === 0 && text === "");
      if (cards === null) return;
      title.textContent = unbroken(cards.title ?? "Cena");
      hint.textContent = unbroken(text);
      // The cards are redrawn; keep the focus on the tapped one.
      const focused = [...list.children].findIndex((child) => child === document.activeElement);
      list.replaceChildren(...cards.cards.map(cardButton));
      (list.children[focused] as HTMLElement | undefined)?.focus({ preventScroll: true });
      const { freeMinutes } = cards;
      const hadFocus = chips.contains(document.activeElement);
      chips.replaceChildren(
        ...(freeMinutes ? [chipRow(actionChip(freeMinutes.label, () => onDuration(freeMinutes.duration)))] : []),
      );
      // The free minutes are filled in; go on with the card they are for.
      if (hadFocus) (chips.querySelector("button") ?? list.querySelector<HTMLElement>('[aria-pressed="true"]'))?.focus({ preventScroll: true });
    },
  };
}
