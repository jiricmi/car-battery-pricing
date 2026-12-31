// PROTOTYPE (#148) D: A + B. B's display, lit cells, colours, condensed figures and month tiles;
// A's tonal surfaces, filled fields, band cards, tab bar and grouped month detail.
// The display scrolls away and a one-line version takes over; the log button stays docked.
import backSvg from "@material-symbols/svg-400/rounded/arrow_back.svg?raw";
import shareSvg from "@material-symbols/svg-400/rounded/share.svg?raw";
import { formatCost, formatKwh } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { A, homeFields, KIND_ICON, kindRows, publicFields, sessionList } from "./a.ts";
import { monthTiles, readout, split } from "./b.ts";
import { btn, CURRENT, icon, KINDS, live, log, money, open, preview, S, set, share, toggle } from "./model.ts";
import type { Direction } from "./main.ts";

const summary = (label: string) => [h("span", { class: "when" }, label), h("span", { class: "huge" }, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), split(CURRENT), ...kindRows(CURRENT)];

export const D: Direction = {
  name: "Spojení A + B",
  tab: A.tab,
  zapis: () => {
    const display = live("readout display", readout);
    const peek = live("peek", () => {
      const p = preview();
      return p ? [h("span", { class: "who" }, icon(KIND_ICON[S.kind]), formatKwh(p.kwh), p.estimate ? h("span", { class: "odhad" }, "odhad") : null), h("b", { class: "num" }, `${p.estimate ? "≈ " : ""}${formatCost(p.cost)}`)] : [h("span", {}, "Doplňte údaje")];
    });
    peek.setAttribute("aria-hidden", "true");
    // Shown once the amount in the display is under the top edge.
    onscroll = () => peek.classList.toggle("shown", display.isConnected && display.getBoundingClientRect().top + 60 < 40);
    return h("main", { class: "a d" }, peek,
      h("h1", {}, "Zápis"),
      h("p", { class: "month" }, "Tento měsíc: ", h("b", {}, `${formatKwh(CURRENT.kwh)} · ${formatCost(CURRENT.total)}`)),
      h("div", { class: "seg" }, ...KINDS.map(([kind, label]) => toggle("", S.kind === kind, () => set({ kind }), icon(KIND_ICON[kind]), label))),
      display, ...(S.kind === "home" ? homeFields() : publicFields()),
      h("div", { class: "dock" }, btn("btn", log, "Zapsat nabíjení")));
  },
  mesice: () => h("main", { class: "a d" }, h("h1", {}, "Měsíce"), btn("hero", () => open(CURRENT), ...summary(`${CURRENT.name} · tento měsíc`)), monthTiles()),
  detail: () => h("main", { class: "a d detail" },
    h("header", {}, btn("back", () => set({ detail: false }, true), icon(backSvg)), h("h1", {}, CURRENT.name)),
    h("div", { class: "hero" }, ...summary("Celkem")), sessionList(),
    h("div", { class: "dock single" }, btn("btn", share, icon(shareSvg), "Vyúčtování"))),
};
