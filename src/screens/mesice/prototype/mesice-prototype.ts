// PROTOTYPE (throwaway, never merge): Měsíce and the month detail with the
// Home / Public breakdown (map #49, ticket #51). Four variants on the real
// Měsíce tab, `?variant=A|B|C|D`, dev server only. In-memory: the real
// Sessions show as Home, sample Sessions are added; nothing is written.
import "./prototype.css";
import { formatCost, formatDay, formatKwh, formatMonth } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import { pageHeader } from "../../../app/page-header.ts";
import { prototypeEditor, prototypeSwitcher, prototypeVariant } from "../../../app/prototype-switcher.ts";
import { editorPage } from "./editor/editor-prototype.ts";
import type { Page, ScreenContext } from "../../../app/screen.ts";
import { capitalize } from "../capitalize.ts";
import { protoState, resetProto, setSimulateNextMonth, simulateNextMonth, type ProtoState } from "./state.ts";
import { setEditorHook, VARIANTS, type Variant } from "./variants.ts";

const pick = (key: string | null): Variant => VARIANTS.find((v) => v.key === key) ?? VARIANTS[0]!;

export function mesicePrototype(ctx: ScreenContext, key: string): HTMLElement {
  const s = protoState(ctx.app.doc, ctx.app.context().now);
  const variant = pick(key);
  const rerender = (): void => ctx.nav.refresh();
  return h(
    "section",
    { class: "screen" },
    h("h1", { class: "screen__title" }, "Měsíce"),
    ...variant.list(ctx, s, (month) => ctx.nav.push(detailPage(month))),
    statePanel(s, rerender),
    prototypeEditor() ? null : prototypeSwitcher(VARIANTS, variant.key, rerender),
  );
}

export function detailPage(month: string): Page {
  return {
    render(ctx) {
      // Ticket #52: with `?editor=`, Session rows open the editor prototype.
      setEditorHook(prototypeEditor() ? (x) => ctx.nav.push(editorPage(x.id)) : null);
      const s = protoState(ctx.app.doc, ctx.app.context().now);
      const variant = pick(prototypeVariant());
      const { header, body } = variant.detail(ctx, s, month);
      return h(
        "section",
        { class: "month-detail" },
        pageHeader(ctx, capitalize(formatMonth(month)), ...header),
        h("div", { class: "month-detail__body" }, ...body, statePanel(s, () => ctx.nav.refresh())),
        prototypeEditor() ? null : prototypeSwitcher(VARIANTS, variant.key, () => ctx.nav.refresh()),
      );
    },
  };
}

/** Not part of the design: the in-memory Sessions. */
function statePanel(s: ProtoState, rerender: () => void): HTMLElement {
  const reset = h("button", { class: "button", type: "button" }, "Reset prototypu");
  reset.addEventListener("click", () => {
    resetProto();
    rerender();
  });
  const simulate = h("input", { type: "checkbox", checked: simulateNextMonth });
  simulate.addEventListener("change", () => {
    setSimulateNextMonth(simulate.checked);
    rerender();
  });
  const rows = [...s.sessions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((x) =>
      h(
        "tr",
        {},
        h("td", {}, formatDay(x.date)),
        h("td", {}, x.kind === "home" ? "Doma" : "Veřejně"),
        h("td", { style: "text-align:right" }, formatKwh(x.kwh)),
        h("td", { style: "text-align:right" }, formatCost(x.cost)),
        h("td", {}, x.sample ? "vzor" : "skutečné"),
      ),
    );
  return h(
    "details",
    { class: "proto-panel" },
    h("summary", {}, "PROTOTYP: data (není součást návrhu)"),
    h(
      "p",
      { style: "margin:8px 0 4px" },
      `Skutečná nabíjení (${s.realCount}) jsou brána jako Doma. Vzorová: tento měsíc Doma + Veřejně (jedno zdarma), ` +
        "minulý smíšený, předminulý jen Doma, před třemi měsíci jen Veřejně.",
    ),
    h(
      "label",
      { style: "display:flex;gap:8px;align-items:center;min-height:32px" },
      simulate,
      "Simulovat 1. den dalšího měsíce (jen C2c)",
    ),
    h("table", { class: "proto-panel__table" }, h("tbody", {}, ...rows)),
    reset,
  );
}
