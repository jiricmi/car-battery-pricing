// PROTOTYPE (throwaway, never merge): Zápis with Home / Public (map #49,
// ticket #50). Four variants on the real Zápis tab, `?variant=A|B|C|D`,
// dev server only. In-memory: nothing is written to the document.
import "./prototype.css";
import { formatCost, formatDay, formatKwh, formatPricePerKwh } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import { prototypeSwitcher } from "../../../app/prototype-switcher.ts";
import type { ScreenContext } from "../../../app/screen.ts";
import { KIND_LABEL } from "./parts.ts";
import { protoState, resetProto, type ProtoState } from "./state.ts";
import { VARIANTS } from "./variants.ts";

export function zapisPrototype(ctx: ScreenContext, key: string): HTMLElement {
  const s = protoState(ctx.app.doc, ctx.app.context().now);
  const variant = VARIANTS.find((v) => v.key === key) ?? VARIANTS[0];
  const rerender = (): void => ctx.nav.refresh();
  return h(
    "section",
    { class: "screen" },
    h("h1", { class: "screen__title" }, "Zápis"),
    variant.render(ctx, s, rerender),
    statePanel(s, rerender),
    prototypeSwitcher(VARIANTS, variant.key, rerender),
  );
}

/** Not part of the design: knobs and the in-memory Sessions. */
function statePanel(s: ProtoState, rerender: () => void): HTMLElement {
  const toggle = (label: string, checked: boolean, set: (value: boolean) => void): HTMLElement => {
    const input = h("input", { type: "checkbox", checked });
    input.addEventListener("change", () => {
      set(input.checked);
      rerender();
    });
    return h("label", { style: "display:flex;gap:8px;align-items:center;min-height:32px" }, input, label);
  };
  const reset = h("button", { class: "button", type: "button" }, "Reset prototypu");
  reset.addEventListener("click", () => {
    resetProto();
    rerender();
  });

  const rows = [...s.sessions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((x) =>
      h(
        "tr",
        {},
        h("td", {}, formatDay(x.date)),
        h("td", {}, KIND_LABEL[x.kind]),
        h("td", {}, x.how),
        h("td", { style: "text-align:right" }, formatKwh(x.kwh)),
        h("td", { style: "text-align:right" }, x.cost === 0 ? "zdarma" : formatCost(x.cost)),
        h("td", {}, x.note),
      ),
    );

  return h(
    "details",
    { class: "proto-panel" },
    h("summary", {}, "PROTOTYP: stav a přepínače (není součást návrhu)"),
    toggle(`Cena nastavena (${formatPricePerKwh(s.price)})`, s.priceSet, (v) => (s.priceSet = v)),
    toggle("Po zápisu pamatovat poslední druh (jinak zpět na Doma)", s.rememberKind, (v) => (s.rememberKind = v)),
    h("p", { style: "margin:8px 0 4px" }, `Auto z Nastavení: ${s.car.name}, ${s.car.cap} kWh, ztráty ${s.car.loss} %`),
    h("p", { style: "margin:0 0 4px" }, `Rozepsáno: ${KIND_LABEL[s.draft.kind]}, způsob ${s.draft.mode}, datum ${s.draft.date}`),
    h("table", { class: "proto-panel__table" }, h("tbody", {}, ...rows)),
    reset,
  );
}
