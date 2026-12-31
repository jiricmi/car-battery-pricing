// PROTOTYPE (#148) A: Material You. Tonal surfaces, large radii, icons, filled fields; the amount and the button stay docked at the bottom.
import editSvg from "@material-symbols/svg-400/rounded/edit_note.svg?raw";
import editFill from "@material-symbols/svg-400/rounded/edit_note-fill.svg?raw";
import calSvg from "@material-symbols/svg-400/rounded/calendar_month.svg?raw";
import calFill from "@material-symbols/svg-400/rounded/calendar_month-fill.svg?raw";
import setSvg from "@material-symbols/svg-400/rounded/settings.svg?raw";
import setFill from "@material-symbols/svg-400/rounded/settings-fill.svg?raw";
import homeSvg from "@material-symbols/svg-400/rounded/home.svg?raw";
import evSvg from "@material-symbols/svg-400/rounded/ev_station.svg?raw";
import receiptSvg from "@material-symbols/svg-400/rounded/receipt_long.svg?raw";
import backSvg from "@material-symbols/svg-400/rounded/arrow_back.svg?raw";
import checkSvg from "@material-symbols/svg-400/rounded/check.svg?raw";
import shareSvg from "@material-symbols/svg-400/rounded/share.svg?raw";
import { formatCost, formatKwh, SESSION_MODES } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { BATTERY, btn, costText, CURRENT, icon, idle, IDLE_HINT, input, KINDS, live, log, ML_KIT, MODE_FIELDS, open, operatorChips, OTHERS, placeChips, powerChips, preview, publicForm, ROWS, S, set, share, splitBar, toggle, type Field, type Month } from "./model.ts";
import type { Direction } from "./main.ts";

export const KIND_ICON = { home: homeSvg, public: evSvg };
const TAB_ICON: Record<string, [string, string]> = { zapis: [editSvg, editFill], mesice: [calSvg, calFill], nastaveni: [setSvg, setFill] };
const f = (name: Field, label: string, hint = "", placeholder = "") =>
  h("div", { class: "field" }, h("label", { class: "box", for: `f-${name}` }, h("span", {}, label), input(name, { placeholder })), hint ? h("p", { class: "hint" }, hint) : null);
const group = (label: string, chips: (HTMLElement | null)[]) => h("div", { class: "group" }, h("p", { class: "label" }, label), h("div", { class: "chips" }, ...chips));

export function publicFields(): HTMLElement[] {
  return [
    h("section", { class: "tonal" },
      h("div", { class: "lead" }, icon(receiptSvg), h("div", {}, h("b", {}, "Vyplnit z dokladu"), h("p", { class: "hint" }, ML_KIT))),
      h("div", { class: "two" }, btn("btn-tonal", log, "Snímek nebo fotka"), btn("btn-tonal", log, "PDF"))),
    h("section", { class: "block" }, f("date", "Datum"), f("place", "Místo (nepovinné)", "", "např. Humpolec, Shell u D1"), h("div", { class: "chips" }, ...placeChips("chip")),
      group("Provozovatel", operatorChips("chip")), group("Výkon stanice", powerChips("chip"))),
    h("section", { class: "block" }, h("div", { class: "two" }, f("pkwh", "Nabito (kWh)"), f("duration", "Doba")),
      live("bands", () => {
        const p = publicForm();
        return [h("p", { class: "label" }, p.title),
          ...p.cards.map((c) => toggle("band", c.selected, c.pick, h("span", { class: "tick" }, icon(checkSvg)), h("b", {}, c.name), h("b", { class: "sum" }, c.sum), h("small", {}, c.terms), c.over ? h("small", { class: "over" }, c.over) : null)),
          p.missing ? h("p", { class: "hint" }, p.missing) : null];
      }),
      idle("text-btn", () => f("idle", "Prostoj (Kč, nepovinné)", IDLE_HINT)),
      f("amount", "Zaplaceno (Kč)", "Nechte prázdné, když ji neznáte. 0 = zdarma"), f("note", "Poznámka")),
  ];
}
export function homeFields(): HTMLElement[] {
  return [h("section", { class: "block" },
    h("div", { class: "seg small" }, ...SESSION_MODES.map(({ mode, label }) => toggle("", S.mode === mode, () => set({ mode }), label))),
    f("date", "Datum"), h("div", { class: "two" }, ...MODE_FIELDS[S.mode].map(([n, l]) => f(n, l))),
    S.mode === "pct" ? h("p", { class: "hint" }, BATTERY, btn("inline", () => set({ tab: "nastaveni" }, true), "Změnit")) : null, f("note", "Poznámka"))];
}
export const kindRows = (m: Month) => KINDS.map(([k, label]) => h("span", { class: `kind ${k}` }, icon(KIND_ICON[k]), h("span", {}, label), h("span", { class: "num" }, formatKwh(m[k].kwh)), h("b", { class: "num" }, formatCost(m[k].cost))));

export const sessionList = () => h("ul", { class: "stack" }, ...ROWS.map((r) => h("li", {}, btn("item session", log, h("span", { class: `avatar ${r.kind}` }, icon(KIND_ICON[r.kind])),
      h("span", { class: "body" },
        h("span", { class: "row" }, h("b", {}, `${r.day}. 12. 2026`), h("b", { class: "num" }, costText(r))),
        r.place ? h("span", {}, r.place) : null, h("small", {}, r.detail),
        r.estimate || r.edited || r.note ? h("small", {}, r.estimate ? h("span", { class: "odhad" }, "odhad") : null, r.edited ? "upraveno" : null, r.edited && r.note ? " · " : null, r.note) : null)))));

export const A: Direction = {
  name: "Material You",
  tab: (label, tab, active) => [h("span", { class: "pill" }, icon(TAB_ICON[tab]![active ? 1 : 0])), label],
  zapis: () => h("main", { class: "a" },
    h("h1", {}, "Zápis"),
    h("p", { class: "month" }, "Tento měsíc: ", h("b", {}, `${formatKwh(CURRENT.kwh)} · ${formatCost(CURRENT.total)}`)),
    h("div", { class: "seg" }, ...KINDS.map(([kind, label]) => toggle("", S.kind === kind, () => set({ kind }), icon(KIND_ICON[kind]), label))),
    ...(S.kind === "home" ? homeFields() : publicFields()),
    h("div", { class: "dock" },
      live("dock-sum", () => {
        const p = preview();
        return p ? [h("b", { class: "num" }, `${p.estimate ? "≈ " : ""}${formatCost(p.cost)}`), h("span", {}, formatKwh(p.kwh), p.estimate ? h("span", { class: "odhad" }, "odhad") : null)] : [h("span", {}, "Doplňte údaje")];
      }),
      btn("btn", log, "Zapsat nabíjení"))),
  mesice: () => h("main", { class: "a" }, h("h1", {}, "Měsíce"),
    btn("hero", () => open(CURRENT), h("span", {}, `${CURRENT.name} · tento měsíc`), h("b", { class: "big" }, formatCost(CURRENT.total)), h("span", {}, formatKwh(CURRENT.kwh)), splitBar(CURRENT), ...kindRows(CURRENT)),
    h("ul", { class: "stack" }, ...OTHERS.map((m) => h("li", {}, btn("item", () => open(m), h("span", { class: "row" }, h("b", {}, m.name), h("b", { class: "num" }, formatCost(m.total))), splitBar(m), ...kindRows(m)))))),
  detail: () => h("main", { class: "a detail" },
    h("header", {}, btn("back", () => set({ detail: false }, true), icon(backSvg)), h("h1", {}, CURRENT.name)),
    h("div", { class: "hero" }, h("span", {}, "Celkem"), h("b", { class: "big" }, formatCost(CURRENT.total)), h("span", {}, formatKwh(CURRENT.kwh)), splitBar(CURRENT), ...kindRows(CURRENT)),
    sessionList(),
    h("div", { class: "dock single" }, btn("btn", share, icon(shareSvg), "Vyúčtování"))),
};
