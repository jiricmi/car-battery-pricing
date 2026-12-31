// PROTOTYPE (#148) B: Dashboard. A readout pinned on top reacts to the form below it; one lit bar of cells
// is used everywhere: battery before → after, free minutes used, the month's Home / Public split.
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/600.css";
import "@fontsource/barlow-semi-condensed/700.css";
import zapSvg from "lucide-static/icons/zap.svg?raw";
import calSvg from "lucide-static/icons/calendar-days.svg?raw";
import setSvg from "lucide-static/icons/settings-2.svg?raw";
import homeSvg from "lucide-static/icons/house.svg?raw";
import evSvg from "lucide-static/icons/ev-charger.svg?raw";
import scanSvg from "lucide-static/icons/scan-text.svg?raw";
import backSvg from "lucide-static/icons/arrow-left.svg?raw";
import { formatCost, formatKwh, SESSION_MODES } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { num } from "./price-lists.ts";
import { BATTERY, btn, costText, CURRENT, F, homeShare, icon, idle, IDLE_HINT, input, KINDS, live, log, ML_KIT, MODE_FIELDS, money, open, operatorChips, OTHERS, placeChips, powerChips, preview, publicForm, ROWS, S, set, share, toggle, type Field, type Month } from "./model.ts";
import type { Direction } from "./main.ts";

const KIND_ICON = { home: homeSvg, public: evSvg };
const TAB_ICON: Record<string, string> = { zapis: zapSvg, mesice: calSvg, nastaveni: setSvg };
const cells = (count: number, cls: (at: number) => string) => h("span", { class: "cells", "aria-hidden": "true" }, ...Array.from({ length: count }, (_, i) => h("i", { class: cls((i + 0.5) / count) })));
export const split = (m: Month, count = 30) => cells(count, (at) => (at < homeShare(m) ? "home" : "public"));
const f = (name: Field, label: string, cls = "", hint = "") => h("label", { class: `tile ${cls}`, for: `f-${name}` }, h("span", {}, label), input(name), hint ? h("small", {}, hint) : null);
const strip = (label: string, chips: (HTMLElement | null)[]) => h("div", { class: "strip" }, h("p", {}, label), h("div", {}, ...chips));

export function readout(): (Node | null)[] {
  const p = preview();
  let bar: HTMLElement | null = null;
  if (S.kind === "home" && S.mode === "pct") {
    const [a, b] = [(num(F.p1) ?? 0) / 100, (num(F.p2) ?? 0) / 100];
    bar = h("div", {}, cells(30, (at) => (at < a ? "had" : at < b ? "on" : "")), h("div", { class: "ends" }, h("span", {}, `${F.p1 || "–"} %`), h("span", {}, `${F.p2 || "–"} %`)));
    const ends = bar.querySelector<HTMLElement>(".ends")!;
    ends.style.paddingLeft = `${Math.min(a, 0.7) * 100}%`;
    ends.style.paddingRight = `${Math.max(0, 1 - Math.max(b, 0.3)) * 100}%`;
  } else if (S.kind === "public") {
    const { minutes, freeMinutes } = publicForm();
    if (minutes !== null && freeMinutes !== null) {
      const scale = Math.max(minutes, freeMinutes) * 1.15;
      bar = h("div", {}, cells(30, (at) => (at * scale > minutes ? "" : at * scale > freeMinutes ? "over" : "on")), h("div", { class: "ends" }, h("span", {}, `${freeMinutes} min zdarma`), minutes > freeMinutes ? h("span", { class: "warn" }, `${Math.ceil(minutes - freeMinutes)} min navíc`) : null));
    }
  }
  return [
    h("div", { class: "figure" }, p ? h("span", { class: "huge" }, p.estimate ? "≈ " : "", money(p.cost)) : h("span", { class: "huge off" }, "–,– Kč"), p?.estimate ? h("span", { class: "odhad" }, "odhad") : null),
    h("p", { class: "kwh" }, p ? formatKwh(p.kwh) : S.kind === "public" ? publicForm().missing || "Zadejte kWh." : "Doplňte údaje"), bar,
  ];
}
const legend = (m: Month) => h("span", { class: "legend" }, ...KINDS.map(([k, label]) => h("span", { class: k }, h("span", {}, icon(KIND_ICON[k]), label), h("b", {}, formatCost(m[k].cost)), h("small", {}, formatKwh(m[k].kwh)))));

export const monthTiles = () => h("ul", { class: "months" }, ...OTHERS.map((m) => h("li", {}, btn("", () => open(m), h("span", { class: "when" }, m.name), h("span", { class: "total" }, money(m.total)), h("small", {}, formatKwh(m.kwh)), split(m, 14),
      ...KINDS.map(([k, label]) => h("span", { class: `mini ${k}` }, h("span", {}, label), h("span", {}, formatCost(m[k].cost))))))));

export const B: Direction = {
  name: "Palubka",
  tab: (label, tab) => [icon(TAB_ICON[tab]!), label],
  zapis: () => h("main", { class: "b" },
    h("div", { class: "topline" }, h("h1", {}, "Zápis"), h("p", {}, "Tento měsíc: ", h("b", {}, `${formatKwh(CURRENT.kwh)} · ${formatCost(CURRENT.total)}`))),
    h("div", { class: "panel pinned" },
      h("div", { class: "kinds" }, ...KINDS.map(([kind, label]) => toggle(kind, S.kind === kind, () => set({ kind }), icon(KIND_ICON[kind]), label))),
      live("readout", readout)),
    S.kind === "home"
      ? h("div", { class: "form" },
          h("div", { class: "modes" }, ...SESSION_MODES.map(({ mode, label }) => toggle("", S.mode === mode, () => set({ mode }), label))),
          h("div", { class: "grid" }, ...MODE_FIELDS[S.mode].map(([n, l]) => f(n, l, S.mode === "kwh" ? "wide big" : "big")), f("date", "Datum"), f("note", "Poznámka")),
          S.mode === "pct" ? h("p", { class: "hint" }, BATTERY, btn("link", () => set({ tab: "nastaveni" }, true), "Změnit")) : null)
      : h("div", { class: "form" },
          h("div", { class: "scan" }, icon(scanSvg), h("div", {}, h("b", {}, "Vyplnit z dokladu"), h("small", {}, ML_KIT)), btn("", log, "Snímek nebo fotka"), btn("", log, "PDF")),
          h("div", { class: "grid" }, f("date", "Datum", "wide"), f("place", "Místo (nepovinné)", "wide")),
          h("div", { class: "chips" }, ...placeChips("chip")),
          strip("Provozovatel", operatorChips("chip")), strip("Výkon stanice", powerChips("chip")),
          h("div", { class: "grid" }, f("pkwh", "Nabito (kWh)", "big"), f("duration", "Doba", "big")),
          live("bands", () => {
            const p = publicForm();
            return [h("p", { class: "label" }, p.title), ...p.cards.map((c) => toggle("band", c.selected, c.pick, h("span", { class: "name" }, c.name), h("span", { class: "sum" }, c.sum), h("small", {}, c.terms), c.over ? h("small", { class: "warn" }, c.over) : null)), p.missing ? h("p", { class: "hint" }, p.missing) : null];
          }),
          idle("link tall", () => h("div", { class: "grid" }, f("idle", "Prostoj (Kč, nepovinné)", "wide", IDLE_HINT))),
          h("div", { class: "grid" }, f("amount", "Zaplaceno (Kč)", "", "0 = zdarma"), f("note", "Poznámka"))),
    btn("go", log, "Zapsat nabíjení")),
  mesice: () => h("main", { class: "b" }, h("div", { class: "topline" }, h("h1", {}, "Měsíce")),
    btn("panel open", () => open(CURRENT), h("span", { class: "when" }, `${CURRENT.name} · tento měsíc`), h("span", { class: "huge" }, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), split(CURRENT), legend(CURRENT)),
    monthTiles()),
  detail: () => h("main", { class: "b detail" },
    h("header", {}, btn("back", () => set({ detail: false }, true), icon(backSvg)), h("h1", {}, CURRENT.name)),
    h("div", { class: "panel" }, h("span", { class: "when" }, "Celkem"), h("span", { class: "huge" }, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), split(CURRENT), legend(CURRENT)),
    h("ul", { class: "line" }, ...ROWS.map((r) => h("li", { class: r.kind }, btn("", log,
      h("span", { class: "node" }, icon(KIND_ICON[r.kind])),
      h("span", { class: "head" }, h("span", {}, `${r.day}. 12. 2026`), r.edited ? h("em", {}, "upraveno") : null, r.estimate ? h("em", { class: "odhad" }, "odhad") : null),
      h("span", { class: "cost" }, costText(r)), r.place ? h("b", {}, r.place) : null, h("small", {}, r.detail), r.note ? h("small", {}, r.note) : null)))),
    h("div", { class: "foot" }, btn("go", share, "Vyúčtování"))),
};
