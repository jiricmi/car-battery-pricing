// PROTOTYPE (#148, #149) B: Dashboard. A readout pinned on top reacts to the form below it; one lit bar of cells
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
import checkSvg from "lucide-static/icons/check.svg?raw";
import historySvg from "lucide-static/icons/history.svg?raw";
import dashedSvg from "lucide-static/icons/circle-dashed.svg?raw";
import alertSvg from "lucide-static/icons/triangle-alert.svg?raw";
import { formatCost, formatKwh, SESSION_MODES } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { num } from "./price-lists.ts";
import { BATTERY, btn, editing, wrong, openEditor, F0, costText, CURRENT, F, homeShare, icon, idle, IDLE_HINT, input, KINDS, live, log, MODE_FIELDS, money, open, operatorChips, OTHERS, placeChips, powerChips, preview, publicForm, settingsError, ROWS, S, set, share, toggle, type Field, type Month } from "./model.ts";
import type { Direction } from "./main.ts";
import { banner, beforeText, editor, emptyMonth, firstRun, header } from "./rest.ts";

const KIND_ICON = { home: homeSvg, public: evSvg };
const TAB_ICON: Record<string, string> = { zapis: zapSvg, mesice: calSvg, nastaveni: setSvg };
const cells = (count: number, cls: (at: number) => string) => h("span", { class: "cells", "aria-hidden": "true" }, ...Array.from({ length: count }, (_, i) => h("i", { class: cls((i + 0.5) / count) })));
export const split = (m: Month, count = 30) => cells(count, (at) => (at < homeShare(m) ? "home" : "public"));
// After reading a Receipt: where each value comes from.
const NOTES: Record<string, [svg: string, text: string, take?: () => void]> = {
  date: [checkSvg, "Z dokladu"], place: [checkSvg, "Z dokladu"], pkwh: [checkSvg, "Z dokladu"],
  operator: [historySvg, "Podle posledního nabíjení na tomto místě"], power: [historySvg, "Podle posledního nabíjení na tomto místě"],
  duration: [dashedSvg, "Doba na dokladu není."],
  amount: [alertSvg, "Na dokladu je 409,47 Kč.", () => { F.amount = "409,47"; set({}); }],
};
function note(name: string): HTMLElement | null {
  const n = S.receipt === "filled" && S.page === "" ? NOTES[name] : undefined;
  if (!n || (name in F && name !== "duration" && name !== "amount" && F[name as Field] !== F0[name as Field]) || (name === "duration" && F.duration) || (name === "amount" && F.amount !== "400")) return null;
  return h("small", { class: `note ${n[0] === dashedSvg ? "none" : ""}` }, icon(n[0]), h("span", {}, n[1]), n[2] ? btn("link", n[2], "Použít") : null);
}
/** A field: its label and underlined input, then the hint and the Receipt note; red while its value is wrong. */
export function f(name: Field, label: string, cls = "", hint = ""): HTMLElement {
  const box = h("div", { class: `cell ${cls}` }, h("label", { class: `tile ${cls}`, for: `f-${name}` }, h("span", {}, label), input(name)), hint ? h("small", {}, hint) : null);
  const state = live("under", () => {
    const bad = (S.tab === "nastaveni" ? settingsError() : wrong())?.at.includes(name) === true && F[name].trim() !== "";
    box.toggleAttribute("data-bad", bad);
    box.querySelector("input")!.setAttribute("aria-invalid", String(bad));
    return [note(name)];
  });
  box.append(state);
  return box;
}
const strip = (label: string, chips: (HTMLElement | null)[]) => h("div", { class: "strip" }, h("p", {}, label), h("div", {}, ...chips));

export function readout(): (Node | null)[] {
  const bad = wrong();
  const p = preview();
  let bar: HTMLElement | null = null;
  if (S.kind === "home" && S.mode === "pct" && !bad) {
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
    h("p", { class: `kwh ${p ? "" : "why"}` }, p ? formatKwh(p.kwh) : S.first && S.kind === "home" ? "Nejdřív nastavte cenu za kWh" : bad ? bad.text : S.kind === "public" ? publicForm().missing || "Zadejte zaplacenou částku." : "Doplňte údaje", p && S.page === "editor" ? h("span", { class: "before" }, ` · ${beforeText()}`) : null),
    S.first && S.kind === "home" ? btn("fix", () => set({ tab: "nastaveni", page: "" }, true), "Nastavit cenu") : null, bar,
  ];
}
const legend = (m: Month) => h("span", { class: "legend" }, ...KINDS.map(([k, label]) => h("span", { class: k }, h("span", {}, icon(KIND_ICON[k]), label), h("b", {}, formatCost(m[k].cost)), h("small", {}, formatKwh(m[k].kwh)))));

export const monthTiles = () => h("ul", { class: "months" }, ...OTHERS.map((m) => h("li", {}, btn("", () => open(m), h("span", { class: "when" }, m.name), h("span", { class: "total" }, money(m.total)), h("small", {}, formatKwh(m.kwh)), split(m, 14),
      ...KINDS.map(([k, label]) => h("span", { class: `mini ${k}` }, h("span", {}, label), h("span", {}, formatCost(m[k].cost))))))));

export const kindSwitch = () => h("div", { class: "kinds" }, ...KINDS.map(([kind, label]) => toggle(kind, S.kind === kind, () => set({ kind }), icon(KIND_ICON[kind]), label)));
const ML_KIT = () => h("details", {}, h("summary", {}, "Text čte Google ML Kit v telefonu"), h("p", {}, "Text čte Google ML Kit přímo v telefonu, doklad se nikam neodesílá. Služby Google Play při tom Googlu posílají anonymní statistiky použití."));
function scan(): HTMLElement {
  if (S.receipt === "reading") return h("div", { class: "scan busy" }, icon(scanSvg), h("div", { role: "status" }, h("b", {}, "Čtu doklad…")), h("span", { class: "cells run", "aria-hidden": "true" }, ...Array.from({ length: 20 }, () => h("i"))), btn("wide", () => set({ receipt: "" }), "Zrušit"));
  return h("div", { class: "scan" }, icon(scanSvg), h("div", {}, h("b", {}, S.receipt === "filled" ? "Zkontrolujte hodnoty podle dokladu." : "Vyplnit z dokladu")),
    S.receipt === "error" ? h("p", { class: "error", role: "alert" }, icon(alertSvg), h("span", {}, "Na obrázku se nepodařilo přečíst žádné údaje o nabíjení. Zkuste ostřejší snímek, nebo je vyplňte ručně.")) : null,
    btn("", () => set({ receipt: "reading" }), "Snímek nebo fotka"), btn("", () => set({ receipt: "reading" }), "PDF"), ML_KIT());
}
const homeForm = () => h("div", { class: "form" },
  S.page === "editor" ? f("date", "Datum") : null,
  h("div", { class: "modes" }, ...SESSION_MODES.map(({ mode, label }) => toggle("", S.mode === mode, () => set({ mode }), label.replace("od–do", "od\u2060–\u2060do")))),
  h("div", { class: "grid" }, ...MODE_FIELDS[S.mode].map(([n, l]) => f(n, l, S.mode === "kwh" ? "wide big" : "big")), S.page === "editor" ? null : f("date", "Datum"), f("note", "Poznámka", S.page === "editor" ? "wide" : "")),
  S.mode === "pct" && S.page !== "editor" ? h("p", { class: "hint" }, BATTERY, btn("link", () => set({ tab: "nastaveni" }, true), "Změnit")) : null);
function publicFormView(): HTMLElement {
  const estimate = S.page === "editor" && editing.estimate;
  return h("div", { class: "form" },
    S.page === "editor" ? null : scan(),
    h("div", { class: "grid" }, f("date", "Datum", "wide"), f("place", "Místo (nepovinné)", "wide")),
    h("div", { class: "chips" }, ...placeChips("chip")),
    h("div", {}, strip("Provozovatel", operatorChips("chip")), note("operator")), h("div", {}, strip("Výkon stanice", powerChips("chip")), note("power")),
    h("div", { class: "grid" }, f("pkwh", "Nabito (kWh)", "big"), f("duration", "Doba", "big")),
    live("bands", () => {
      const p = publicForm();
      return [h("p", { class: "label" }, p.title), ...p.cards.map((c) => toggle("band", c.selected, c.pick, h("span", { class: "name" }, c.name), h("span", { class: "sum" }, c.sum), h("small", {}, c.terms), c.over ? h("small", { class: "warn" }, c.over) : null)),
        p.missing ? h("p", { class: "hint" }, p.missing) : null,
        p.freeChip !== null ? h("div", { class: "chips flat" }, btn("chip", () => { F.duration = `0:${p.freeChip}:00`; set({}); }, `do ${p.freeChip} min (zdarma)`)) : null];
    }),
    estimate ? live("box", () => {
      const p = publicForm();
      return [h("h3", {}, "Odhad"), h("p", {}, p.calc.replace(/ Kč/g, "\u00a0Kč") || p.missing || "Nahradí ho částka z faktury."), p.from ? h("small", {}, p.from) : null, p.preview?.estimate ? btn("alt", () => { F.amount = String(p.preview!.cost).replace(".", ","); set({}); }, "Odhad sedí") : null];
    }) : null,
    idle("link tall", () => h("div", { class: "grid" }, f("idle", "Prostoj (Kč, nepovinné)", "wide", IDLE_HINT))),
    h("div", { class: "grid" }, f("amount", estimate ? "Částka z faktury (Kč)" : "Zaplaceno (Kč)", "", "0 = zdarma"), f("note", "Poznámka")));
}
export const editForm = () => (S.kind === "home" ? homeForm() : publicFormView());

export const B: Direction = {
  name: "Palubka",
  tab: (label, tab) => [icon(TAB_ICON[tab]!), label],
  zapis: () => h("main", { class: "b" }, banner(),
    h("div", { class: "topline" }, h("h1", {}, "Zápis"), h("p", {}, "Tento měsíc: ", h("b", {}, S.empty ? "0,00 kWh · 0,00 Kč" : `${formatKwh(CURRENT.kwh)} · ${formatCost(CURRENT.total)}`))),
    firstRun(),
    h("div", { class: "panel pinned" }, kindSwitch(), live("readout", readout)),
    editForm(),
    live("stack", () => { const go = btn("go", log, "Zapsat nabíjení"); go.disabled = !preview(); return [go]; })),
  mesice: () => h("main", { class: "b" }, banner(), h("div", { class: "topline" }, h("h1", {}, "Měsíce")),
    S.empty ? emptyMonth() : btn("panel open", () => open(CURRENT), h("span", { class: "when" }, `${CURRENT.name} · tento měsíc`), h("span", { class: "huge" }, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), split(CURRENT), legend(CURRENT)),
    S.empty ? null : monthTiles()),
  editor: () => editor(),
  detail: () => h("main", { class: "b detail" },
    header(CURRENT.name, () => set({ page: "" }, true)),
    h("div", { class: "panel" }, h("span", { class: "when" }, "Celkem"), h("span", { class: "huge" }, money(CURRENT.total)), h("span", { class: "kwh" }, formatKwh(CURRENT.kwh)), split(CURRENT), legend(CURRENT)),
    h("ul", { class: "line" }, ...ROWS.map((r) => h("li", { class: r.kind }, btn("", () => openEditor(r),
      h("span", { class: "node" }, icon(KIND_ICON[r.kind])),
      h("span", { class: "head" }, h("span", {}, `${r.day}. 12. 2026`), r.edited ? h("em", {}, "upraveno") : null, r.estimate ? h("em", { class: "odhad" }, "odhad") : null),
      h("span", { class: "cost" }, costText(r)), r.place ? h("b", {}, r.place) : null, h("small", {}, r.detail), r.note ? h("small", {}, r.note) : null)))),
    h("div", { class: "foot" }, btn("go", share, "Vyúčtování"))),
};
