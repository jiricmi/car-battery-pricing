// PROTOTYPE (#148) C: Receipt. No cards: ruled lines, labels left, values right. The form reads as a receipt that ends
// in its total; months are a ledger. No icons except the back arrow.
import "@fontsource-variable/ibm-plex-sans/index.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import { formatCost, formatKwh, SESSION_MODES } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { BATTERY, btn, CURRENT, costText, idle, IDLE_HINT, input, KINDS, live, log, ML_KIT, MODE_FIELDS, money, open, operatorChips, OTHERS, placeChips, powerChips, preview, publicForm, ROWS, S, set, share, splitBar, toggle, type Field, type Month } from "./model.ts";
import type { Direction } from "./main.ts";

const f = (name: Field, label: string, hint = "", placeholder = "") => h("label", { class: `ln ${["place", "note"].includes(name) ? "text" : ""}`, for: `f-${name}` }, h("span", {}, label, hint ? h("small", {}, hint) : null), input(name, { placeholder }));
const words = (label: string, chips: (HTMLElement | null)[]) => h("div", { class: "words" }, h("p", {}, label), h("div", {}, ...chips));
const mark = (kind: string) => h("i", { class: `mark ${kind}` });
const kinds = (m: Month) => KINDS.map(([k, label]) => h("span", { class: "entry" }, h("span", {}, mark(k), label), h("span", {}, formatKwh(m[k].kwh)), h("span", {}, formatCost(m[k].cost))));

export const C: Direction = {
  name: "Účtenka",
  tab: (label) => [label],
  zapis: () => h("main", { class: "c" },
    h("header", { class: "top" }, h("h1", {}, "Zápis"), h("p", {}, "Tento měsíc: ", h("b", {}, `${formatKwh(CURRENT.kwh)} · ${formatCost(CURRENT.total)}`))),
    h("div", { class: "kindsw" }, ...KINDS.map(([kind, label]) => toggle(kind, S.kind === kind, () => set({ kind }), mark(kind), label))),
    S.kind === "home"
      ? h("div", {},
          h("div", { class: "modes" }, ...SESSION_MODES.map(({ mode, label }) => toggle("", S.mode === mode, () => set({ mode }), label))),
          f("date", "Datum"), ...MODE_FIELDS[S.mode].map(([n, l]) => f(n, l)), f("note", "Poznámka"),
          S.mode === "pct" ? h("p", { class: "fine" }, BATTERY, btn("link", () => set({ tab: "nastaveni" }, true), "Změnit")) : null)
      : h("div", {},
          h("div", { class: "scan" }, h("p", {}, "Vyplnit z dokladu: ", btn("link", log, "Snímek nebo fotka"), " ", btn("link", log, "PDF")), h("p", { class: "fine" }, ML_KIT)),
          f("date", "Datum"), f("place", "Místo", "nepovinné", "např. Humpolec"), h("div", { class: "sugg" }, ...placeChips("link")),
          words("Provozovatel", operatorChips("word")), words("Výkon stanice", powerChips("word")),
          f("pkwh", "Nabito (kWh)"), f("duration", "Doba"),
          live("bands", () => {
            const p = publicForm();
            return [h("p", { class: "fine" }, p.title), ...p.cards.map((c) => toggle("band", c.selected, c.pick, h("span", { class: "lead" }, h("span", { class: "name" }, c.name), h("span", { class: "dots" }), h("span", { class: "sum" }, c.sum)), h("small", {}, c.terms), c.over ? h("small", {}, c.over) : null)), p.missing ? h("p", { class: "fine" }, p.missing) : null];
          }),
          idle("link tall", () => f("idle", "Prostoj (Kč)", IDLE_HINT)),
          f("amount", "Zaplaceno (Kč)", "0 = zdarma"), f("note", "Poznámka")),
    live("total", () => {
      const p = preview();
      return [h("span", {}, p ? formatKwh(p.kwh) : "Doplňte údaje", p?.estimate ? h("em", {}, "odhad") : null), p ? h("strong", {}, p.estimate ? "≈ " : "", money(p.cost)) : h("strong", {}, "–")];
    }),
    btn("go", log, "Zapsat nabíjení")),
  mesice: () => h("main", { class: "c" }, h("header", { class: "top" }, h("h1", {}, "Měsíce")),
    btn("now", () => open(CURRENT), h("span", {}, `${CURRENT.name} · tento měsíc`), h("strong", {}, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), splitBar(CURRENT), ...kinds(CURRENT)),
    h("ul", { class: "ledger" }, ...OTHERS.map((m) => h("li", {}, btn("", () => open(m), h("span", { class: "lead" }, h("span", { class: "name" }, m.name), h("span", { class: "dots" }), h("span", { class: "sum" }, formatCost(m.total))), ...kinds(m)))))),
  detail: () => h("main", { class: "c detail" },
    h("header", { class: "back" }, btn("", () => set({ detail: false }, true), "←"), h("h1", {}, CURRENT.name)),
    h("div", { class: "now" }, h("span", {}, "Celkem"), h("strong", {}, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), splitBar(CURRENT), ...kinds(CURRENT)),
    h("ul", { class: "days" }, ...ROWS.map((r) => h("li", {}, btn("", log, h("span", { class: "day" }, `${r.day}. 12.`, mark(r.kind)),
      h("span", { class: "what" }, h("span", { class: "sum" }, costText(r)), h("b", {}, r.place || "Doma"), h("small", {}, r.detail), r.estimate || r.edited || r.note ? h("small", {}, r.estimate ? h("em", {}, "odhad") : null, [r.edited ? "upraveno" : "", r.note].filter(Boolean).join(" · ")) : null))))),
    h("div", { class: "foot" }, btn("go", share, "Vyúčtování"))),
};
