// PROTOTYPE (#148), throwaway, never merge. Made-up data and the form's state, in memory only.
// Shared by the three directions; each one draws it with its own layout.
import { formatCost, formatDecimal, formatKwh, formatPower, RATED_POWER_PICKS } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { GREEN_KEYS, PUB_KEYS } from "./palette.ts";
import { bandFor, bandTerms, calculate, listFor, listName, num, parseDuration, price, validity, type Band } from "./price-lists.ts";

const q = new URLSearchParams(location.search);
const pick = <T extends string>(name: string, all: readonly T[], fallback: T): T => all.find((x) => x === q.get(name)) ?? fallback;

export const S = {
  green: pick("green", GREEN_KEYS, "zelena"),
  pub: pick("pub", PUB_KEYS, "oranzova"),
  scheme: pick("scheme", ["auto", "light", "dark"], "auto"),
  tab: pick("tab", ["zapis", "mesice", "nastaveni"], "zapis"),
  kind: pick("kind", ["home", "public"], "home"),
  mode: "pct" as "pct" | "kwh" | "meter",
  detail: q.get("detail") === "1",
  allOperators: false,
  idleOpen: false,
  band: null as string | null,
};
export const F = {
  date: "2026-12-31", note: "", p1: "20", p2: "80", kwh: "12,5", start: "1250,5", end: "1268,9",
  place: "Zelený park", operator: "PRE", power: "150", pkwh: "38,4", duration: "0:34:00", amount: "", idle: "",
};
export type Field = keyof typeof F;

let draw = (): void => {};
export const onDraw = (fn: () => void): void => void (draw = fn);
/** Changes the state and redraws the whole screen, scroll kept. */
export function set(next: Partial<typeof S>, top = false, tell = true): void {
  Object.assign(S, next);
  const url = new URL(location.href);
  for (const k of ["green", "pub", "scheme", "tab", "kind"] as const) url.searchParams.set(k, S[k]);
  if (S.detail) url.searchParams.set("detail", "1");
  else url.searchParams.delete("detail");
  history.replaceState(null, "", url);
  draw();
  if (top) scrollTo(0, 0);
  // The page with the visual language keeps its phones on the same screen.
  if (tell && parent !== window) parent.postMessage({ tab: S.tab, kind: S.kind, detail: S.detail }, location.origin);
}
export function fill(next: Partial<typeof F>): void {
  Object.assign(F, next);
  if ("operator" in next || "power" in next || "date" in next) S.band = null;
  draw();
}

// Parts redrawn while typing, so the input keeps its focus.
let lives: (() => void)[] = [];
export const resetLives = (): void => void (lives = []);
export function live(cls: string, render: () => (Node | string | null)[]): HTMLElement {
  const box = h("div", { class: cls });
  const update = () => box.replaceChildren(...render().filter((x) => x !== null));
  lives.push(update);
  update();
  return box;
}
export function input(name: Field, attrs: Record<string, string> = {}): HTMLInputElement {
  const text = ["date", "note", "place"].includes(name);
  const el = h("input", { id: `f-${name}`, type: name === "date" ? "date" : "text", autocomplete: "off", inputmode: text || name === "duration" ? undefined : "decimal", ...attrs, value: F[name] });
  el.addEventListener("input", () => {
    F[name] = el.value;
    if (name === "date") S.band = null;
    lives.forEach((u) => u());
  });
  return el;
}

export function btn(cls: string, onTap: () => void, ...children: (Node | string | null)[]): HTMLButtonElement {
  const b = h("button", { type: "button", class: cls }, ...children);
  b.addEventListener("click", onTap);
  return b;
}
export function toggle(cls: string, pressed: boolean, onTap: () => void, ...children: (Node | string | null)[]): HTMLButtonElement {
  const b = btn(cls, onTap, ...children);
  b.setAttribute("aria-pressed", String(pressed));
  return b;
}
export function icon(svg: string): HTMLElement {
  const s = h("span", { class: "ico", "aria-hidden": "true" });
  s.innerHTML = svg.slice(svg.indexOf("<svg"));
  return s;
}
/** "1 599,67 Kč" with the part after the comma in its own element, so it can be set smaller. */
export function money(cost: number): HTMLElement {
  const [whole, rest] = formatCost(cost).split(",");
  return h("span", { class: "money" }, whole, h("small", {}, `,${rest}`));
}
export function toast(text: string): void {
  document.querySelector(".p-toast")?.remove();
  const t = h("div", { class: "p-toast", role: "status" }, text);
  document.querySelector(".proto")!.append(t);
  setTimeout(() => t.remove(), 2500);
}
export const log = (): void => toast("Zapsáno (jen v prototypu)");

const PRICE = 4.03;
const round = (x: number): number => Math.round(x * 100) / 100;
export type Preview = { kwh: number; cost: number; estimate: boolean };

export function homePreview(): Preview | null {
  const a = num(S.mode === "meter" ? F.start : F.p1);
  const b = num(S.mode === "meter" ? F.end : F.p2);
  const kwh = S.mode === "kwh" ? num(F.kwh) : a === null || b === null ? null : S.mode === "meter" ? b - a : ((b - a) / 100) * 77 * 1.12;
  return kwh !== null && kwh > 0 ? { kwh: round(kwh), cost: round(round(kwh) * PRICE), estimate: false } : null;
}

export type BandCard = { name: string; sum: string; terms: string; over: string; selected: boolean; pick: () => void };
export function publicForm() {
  const list = F.operator ? listFor(F.operator, F.date) : undefined;
  const kwh = num(F.pkwh);
  const seconds = parseDuration(F.duration);
  const own = num(F.amount);
  const band: Band | undefined = list && (list.bands.find((b) => b.name === S.band) ?? bandFor(list, num(F.power)));
  const calcOf = (b: Band) => (kwh && (seconds !== null || b.feePerMinute === 0) ? calculate(b, kwh, seconds ?? 0, num(F.idle) ?? 0) : null);
  const calc = band ? calcOf(band) : null;
  const cards: BandCard[] = (list?.bands ?? []).map((b) => {
    const c = calcOf(b);
    return {
      name: b.name,
      sum: c ? `≈ ${formatCost(c.total)}` : "–",
      terms: bandTerms(b),
      over: c && c.over > 0 ? `z toho ${c.over} min navíc = ${formatCost(c.fee)}` : "",
      selected: b === band && own === null,
      pick: () => { F.amount = ""; set({ band: b.name }); },
    };
  });
  const missing = !F.operator ? "Vyberte provozovatele, nebo zadejte částku."
    : !list ? `Ceník ${F.operator} nemám. Zadejte částku.`
    : !band ? "Vyberte pásmo ceníku."
    : !kwh ? "Zadejte kWh."
    : !calc ? `Zadejte dobu: po ${band.freeMinutes} min se platí ${price(band.feePerMinute)} Kč/min.` : "";
  const total = own ?? calc?.total ?? null;
  const preview: Preview | null = kwh && total !== null ? { kwh, cost: total, estimate: own === null } : null;
  return {
    cards, preview, missing: own === null ? missing : "",
    title: list ? `Pásmo: ceník ${listName(list)}, platí ${validity(list)}` : "Cena",
    minutes: seconds === null ? null : seconds / 60,
    freeMinutes: band && band.feePerMinute > 0 ? band.freeMinutes : null,
  };
}
export const preview = (): Preview | null => (S.kind === "home" ? homePreview() : publicForm().preview);
export const previewText = (p: Preview): string => `${formatKwh(p.kwh)} · ${p.estimate ? "≈ " : ""}${formatCost(p.cost)}`;

export const KINDS = [["home", "Doma"], ["public", "Veřejně"]] as const;
export const PLACES: [string, string, string][] = [["Zelený park", "PRE", "150"], ["Humpolec, Shell u D1", "Shell", "150"], ["Lidl Jihlava", "Lidl", "50"]];
const OPS = ["ČEZ", "PRE", "E.ON", "Shell", "Lidl", "Tesla", "innogy", "Ionity", "MOL", "ORLEN"];
/** Chips of the public details, drawn by each direction's `chip`. */
export const placeChips = (cls: string) => PLACES.filter(([p]) => p !== F.place).map(([place, operator, power]) => btn(cls, () => fill({ place, operator, power }), place));
export const operatorChips = (cls: string) => [
  ...OPS.slice(0, S.allOperators ? OPS.length : 5).map((o) => toggle(cls, F.operator === o, () => fill({ operator: F.operator === o ? "" : o }), o)),
  S.allOperators ? null : btn(cls, () => set({ allOperators: true }), "Další… (17)"),
];
export const powerChips = (cls: string) => RATED_POWER_PICKS.map((kw) => toggle(cls, F.power === String(kw), () => fill({ power: F.power === String(kw) ? "" : String(kw) }), formatPower(kw)));
/** Idle amount: a link until it's wanted. */
export const idle = (link: string, field: () => HTMLElement): HTMLElement =>
  S.idleOpen ? field() : btn(link, () => set({ idleOpen: true }), "＋ Přidat prostoj (Kč)");
export const IDLE_HINT = "Přičte se k ceně. Jde doplnit i později.";

export type Row = { day: number; kind: "home" | "public"; place: string; detail: string; kwh: number; cost: number; estimate: boolean; note: string; edited: boolean };
const home = (day: number, inputs: string, kwh: number, rest: Partial<Row> = {}): Row =>
  ({ day, kind: "home", place: "", detail: [inputs, formatKwh(kwh), "4,03 Kč/kWh"].filter(Boolean).join(" · "), kwh, cost: round(kwh * PRICE), estimate: false, note: "", edited: false, ...rest });
const pub = (day: number, place: string, kwh: number, cost: number, where: string, rest: Partial<Row> = {}): Row =>
  ({ day, kind: "public", place, detail: [formatKwh(kwh), cost ? `${formatDecimal(cost / kwh, 2)} Kč/kWh` : "", where].filter(Boolean).join(" · "), kwh, cost, estimate: false, note: "", edited: false, ...rest });
export const ROWS: Row[] = [
  home(3, "35 → 80 %", 38.81),
  pub(9, "Humpolec, Shell u D1", 42.6, 639, "Shell · 150 kW"),
  home(14, "20 → 80 %", 51.74),
  pub(20, "Zelený park", 38.4, 545.6, "PRE · 150 kW", { estimate: true }),
  pub(27, "Lidl Jihlava", 11.2, 0, "Lidl · 50 kW", { note: "Při nákupu" }),
  home(29, "", 12.5, { edited: true, note: "Po cestě z hor" }),
];
export const costText = (r: Row): string => (r.cost === 0 ? "zdarma" : `${r.estimate ? "≈ " : ""}${formatCost(r.cost)}`);

export type Month = { name: string; kwh: number; total: number; home: { kwh: number; cost: number }; public: { kwh: number; cost: number } };
const month = (name: string, hk: number, hc: number, pk: number, pc: number): Month =>
  ({ name, kwh: hk + pk, total: hc + pc, home: { kwh: hk, cost: hc }, public: { kwh: pk, cost: pc } });
const sum = (kind: string, key: "kwh" | "cost"): number => ROWS.filter((r) => r.kind === kind).reduce((a, r) => a + r[key], 0);
export const CURRENT = month("Prosinec 2026", sum("home", "kwh"), sum("home", "cost"), sum("public", "kwh"), sum("public", "cost"));
export const OTHERS = [
  month("Listopad 2026", 206.96, 834.05, 0, 0),
  month("Říjen 2026", 129.35, 521.28, 84.2, 1178.8),
  month("Září 2026", 155.22, 625.54, 31.5, 409.5),
  month("Srpen 2026", 51.74, 208.51, 176.9, 2476.6),
];
export const open = (m: Month): void => (m === CURRENT ? set({ detail: true }, true) : toast("V prototypu jde otevřít jen prosinec"));
export const homeShare = (m: Month): number => (m.total ? m.home.cost / m.total : 0);
export function splitBar(m: Month): HTMLElement {
  const a = h("i", { class: "home" });
  const b = h("i", { class: "public" });
  a.style.flexGrow = String(homeShare(m));
  b.style.flexGrow = String(1 - homeShare(m));
  return h("span", { class: "split", "aria-hidden": "true" }, homeShare(m) ? a : null, homeShare(m) < 1 ? b : null);
}
export const share = (): void => toast("Vyúčtování se v prototypu nesdílí");
export const ML_KIT = "Text čte Google ML Kit v telefonu";
export const MODE_FIELDS: Record<typeof S.mode, [Field, string][]> = {
  pct: [["p1", "Baterie před nabitím (%)"], ["p2", "Baterie po nabití (%)"]],
  kwh: [["kwh", "Odečteno (kWh)"]],
  meter: [["start", "Elektroměr od (kWh)"], ["end", "Elektroměr do (kWh)"]],
};
export const BATTERY = "Baterie 77 kWh, ztráty 12 % · ";
