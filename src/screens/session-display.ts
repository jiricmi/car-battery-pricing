// The pinned top of a Session form (docs/spec.md §5.1): the Doma / Veřejně
// switch and joined to it the display, filled with the kind's colour, with
// what the form as typed comes to.
import "./session-display.css";
import {
  formatKwh,
  formatPreviewCost,
  formatPricePerKwh,
  formatUpTo2Decimals,
  PRICE_NOT_SET,
  type SessionKind,
  type SessionPreview,
} from "../core/index.ts";
import { amount } from "../app/amount.ts";
import { button } from "../app/button.ts";
import { cellBar } from "../app/cell-bar.ts";
import { h, unbroken } from "../app/dom.ts";
import { pinned } from "../app/pinned.ts";
import { estimateMark } from "../app/tag.ts";

export type SessionDisplayOptions = {
  /** From `sessionSwitches`. */
  kindSwitch: HTMLElement;
  /** "Nastavit cenu" was tapped; it shows while the Price per kWh isn't set (never in the Session editor). */
  onSetPrice?: () => void;
};

export type SessionDisplay = {
  /** The pinned block; its parent is what it stays on top of. */
  element: HTMLElement;
  /** `previous`: a line about the cost before the edit, in the Session editor. */
  show(kind: SessionKind, preview: SessionPreview, previous?: string): void;
};

/** In place of the amount while there's no valid result. */
const NO_AMOUNT = "–,– Kč";

export function sessionDisplay({ kindSwitch, onSetPrice }: SessionDisplayOptions): SessionDisplay {
  const figure = h("div", { class: "display__figure" });
  const line = h("p", { class: "display__line" });
  const before = h("p", { class: "display__previous" });
  // Read as a whole after every change.
  const result = h("div", { class: "display__result", "aria-live": "polite", "aria-atomic": "true" }, figure, line, before);
  const setPrice = button("Nastavit cenu");
  if (onSetPrice) setPrice.addEventListener("click", onSetPrice);
  const bar = cellBar();
  const block = h("div", { class: "display" }, result, setPrice, bar.element);
  let shown = "";

  return {
    element: pinned(kindSwitch, block),
    show(kind, preview, previous = "") {
      block.dataset.kind = kind;
      setPrice.hidden = preview.problem !== PRICE_NOT_SET;
      showBar(preview);

      const texts = resultTexts(kind, preview);
      // Left alone when it stays, so a screen reader doesn't repeat it.
      const key = JSON.stringify({ ...texts, previous });
      if (key === shown) return;
      shown = key;
      const cost = amount(texts.amount ?? NO_AMOUNT);
      // Only what's wrong is read then.
      if (texts.amount === null) cost.setAttribute("aria-hidden", "true");
      figure.replaceChildren(cost, ...(texts.estimate ? [estimateMark()] : []));
      line.replaceChildren(
        ...texts.line.map((part, index) =>
          index === 0 ? h("span", {}, part) : h("span", { class: "display__more" }, " · ", h("span", {}, part)),
        ),
      );
      before.textContent = unbroken(previous);
      before.hidden = previous === "";
      line.classList.toggle("display__line--problem", texts.amount === null);
    },
  };

  function showBar({ battery, minutes, problem }: SessionPreview): void {
    bar.element.hidden = (battery === null && minutes === null) || problem === PRICE_NOT_SET;
    if (minutes !== null) bar.show(minutes.segments, minutes.labels);
    if (battery === null) return;
    const { before, after } = battery;
    if (before === null || after === null) {
      bar.show([], [{ text: "– %", at: 0 }, { text: "– %", at: 1 }]);
      return;
    }
    const percent = (value: number): string => `${formatUpTo2Decimals(value)} %`;
    bar.show(
      [{ to: before / 100, look: "dimmed" }, { to: after / 100, look: "lit" }],
      [{ text: percent(before), at: before / 100 }, { text: percent(after), at: after / 100 }],
    );
  }
}

type ResultTexts = { amount: string | null; estimate: boolean; line: string[] };

function resultTexts(kind: SessionKind, { cost, kwh, price, estimate, problem }: SessionPreview): ResultTexts {
  if (problem !== null || cost === null || kwh === null) return { amount: null, estimate: false, line: [unbroken(problem ?? "")] };
  return {
    amount: formatPreviewCost(kind, cost, estimate),
    estimate,
    line: [formatKwh(kwh), ...(price === null ? [] : [formatPricePerKwh(price)])],
  };
}
