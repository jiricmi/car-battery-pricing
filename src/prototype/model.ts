// PROTOTYPE (#148, #149), throwaway, never merge. Made-up data and the form's state, in memory only.
// Shared by the three directions; each one draws it with its own layout.
import { formatCost, formatDecimal, formatKwh, formatPower, RATED_POWER_PICKS } from "../core/index.ts";
import alertSvg from "lucide-static/icons/circle-alert.svg?raw";
import checkSvg from "lucide-static/icons/check.svg?raw";
import { h } from "../app/dom.ts";
import { GREEN_KEYS, PUB_KEYS } from "./palette.ts";
import { bandFor, bandTerms, calcText, calculate, listFor, listName, num, parseDuration, price, validity, type Band } from "./price-lists.ts";

const q = new URLSearchParams(location.search);
const pick = <T extends string>(name: string, all: readonly T[], fallback: T): T => all.find((x) => x === q.get(name)) ?? fallback;

export const S = {
  green: pick("green", GREEN_KEYS, "zelena"),
  pub: pick("pub", PUB_KEYS, "modra"),
  scheme: pick("scheme", ["auto", "light", "dark"], "auto"),
  tab: pick("tab", ["zapis", "mesice", "nastaveni"], "zapis"),
  kind: pick("kind", ["home", "public"], "home"),
  mode: "pct" as "pct" | "kwh" | "meter",
  page: "" as "" | "detail" | "editor" | "operator" | "prices",
  /** What the scene shows; see scenes.ts. */
  first: false, empty: false, broken: false, armed: false, startEmpty: false,
  receipt: "" as "" | "reading" | "filled" | "error",
  backup: "ok" as "ok" | "phone" | "unavailable" | "failed",
  restore: "" as "" | "preview" | "rejected",
  toast: "" as "" | "ok" | "error",
  op: "PRE",
  allOperators: false,
  idleOpen: false,
  band: null as string | null,
};
export const F = {
  date: "2026-12-31", note: "", p1: "20", p2: "80", kwh: "12,5", start: "1250,5", end: "1268,9",
  place: "Zelený park", operator: "PRE", power: "150", pkwh: "38,4", duration: "0:34:00", amount: "", idle: "",
  price: "4,03", cap: "77", loss: "12", ePrice: "4,03", eCap: "77", eLoss: "12",
};
export const S0 = { ...S, kind: "home" as "home" | "public", tab: "zapis" as "zapis" | "mesice" | "nastaveni" };
export const F0 = { ...F };
export type Field = keyof typeof F;

let draw = (): void => {};
export const onDraw = (fn: () => void): void => void (draw = fn);
/** Changes the state and redraws the whole screen, scroll kept. */
export function set(next: Partial<typeof S>, top = false, tell = true): void {
  Object.assign(S, next);
  draw();
  if (top) scrollTo(0, 0);
  // The page with the visual language keeps its phones on the same screen.
  if (tell && parent !== window) parent.postMessage({ S: { ...S, scheme: undefined }, F: { ...F } }, location.origin);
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
export function toast(text: string, error = false, stay = false): void {
  document.querySelector(".p-toast")?.remove();
  const t = h("div", { class: `p-toast ${error ? "bad" : ""}`, role: "status" }, icon(error ? alertSvg : checkSvg), h("span", {}, text));
  document.querySelector(".proto")!.append(t);
  if (!stay) setTimeout(() => t.remove(), 3500);
}
export function log(): void {
  const p = preview();
  if (p) toast(`Zapsáno ${S.kind === "home" ? "doma" : "veřejně"}: ${previewText(p)}${p.estimate ? " (odhad)" : ""}`);
}
export const later = (): void => toast("V prototypu nic nedělá");

const PRICE = 4.03;
const round = (x: number): number => Math.round(x * 100) / 100;
export type Preview = { kwh: number; cost: number; estimate: boolean };

export function homePreview(): Preview | null {
  if (homeError() || (S.first && S.page !== "editor")) return null;
  const editor = S.page === "editor";
  const [unit, cap, loss] = editor ? [num(F.ePrice)!, num(F.eCap)!, num(F.eLoss)!] : [PRICE, 77, 12];
  const kwh = S.mode === "kwh" ? num(F.kwh)! : S.mode === "meter" ? num(F.end)! - num(F.start)! : ((num(F.p2)! - num(F.p1)!) / 100) * cap * (1 + loss / 100);
  return { kwh: round(kwh), cost: round(round(kwh) * unit), estimate: false };
}
/** What's wrong and at which fields; the texts are the core's. */
export type Wrong = { text: string; at: Field[] } | null;
export function settingsError(price: Field = "price", cap: Field = "cap", loss: Field = "loss", battery = true): Wrong {
  const [p, c, l] = [num(F[price]), num(F[cap]), num(F[loss])];
  if (!F[price].trim()) return { text: "Zadejte cenu za kWh.", at: [price] };
  if (p === null) return { text: "Cena musí být číslo, např. 4,03.", at: [price] };
  if (p <= 0) return { text: "Cena musí být větší než 0.", at: [price] };
  if (!battery) return null;
  if (c === null) return { text: "Kapacita musí být číslo, např. 52,5.", at: [cap] };
  if (c < 1 || c > 200) return { text: "Kapacita musí být od 1 do 200 kWh.", at: [cap] };
  if (l === null) return { text: "Ztráty musí být číslo, např. 12.", at: [loss] };
  return l < 0 || l > 50 ? { text: "Ztráty musí být od 0 do 50 %.", at: [loss] } : null;
}
export function homeError(): Wrong {
  const names = MODE_FIELDS[S.mode].map(([n]) => n);
  const [a, b] = names.map((n) => num(F[n]));
  if (S.mode === "kwh") {
    if (a == null) return { text: F.kwh.trim() ? "Množství musí být číslo, např. 12,5." : "Zadejte množství v kWh.", at: names };
    if (a <= 0) return { text: "Množství musí být větší než 0 kWh.", at: names };
  } else {
    const pct = S.mode === "pct";
    if (names.some((n) => !F[n].trim())) return { text: pct ? "Zadejte procenta baterie před i po nabití." : "Zadejte stav elektroměru od i do.", at: names.filter((n) => !F[n].trim()) };
    if (a == null || b == null) return { text: pct ? "Procenta musí být číslo, např. 20." : "Stav elektroměru musí být číslo, např. 1250,5.", at: names.filter((n) => num(F[n]) === null) };
    if (pct && (a < 0 || b > 100)) return { text: "Procenta musí být od 0 do 100.", at: [a < 0 ? names[0]! : names[1]!] };
    if (b <= a) return { text: pct ? "Konečná procenta musí být větší než počáteční." : "Stav „do“ musí být větší než stav „od“.", at: [names[1]!] };
  }
  return S.page === "editor" ? settingsError("ePrice", "eCap", "eLoss", S.mode === "pct") : null;
}
export function publicError(): Wrong {
  const [kwh, amount] = [num(F.pkwh), num(F.amount)];
  if (F.pkwh.trim() && kwh === null) return { text: "Množství musí být číslo, např. 12,5.", at: ["pkwh"] };
  if (kwh !== null && kwh <= 0) return { text: "Množství musí být větší než 0 kWh.", at: ["pkwh"] };
  if (F.amount.trim() && amount === null) return { text: "Částka musí být číslo, např. 380.", at: ["amount"] };
  return null;
}
export const wrong = (): Wrong => (S.kind === "home" ? homeError() : publicError());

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
    calc: calc && kwh && band ? calcText(band, kwh, calc) : "", from: list && band ? `Ceník ${listName(list)}, pásmo ${band.name}` : "",
    freeChip: own === null && list && band && !calc && kwh && band.feePerMinute > 0 ? band.freeMinutes : null,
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
export const open = (m: Month): void => (m === CURRENT ? set({ page: "detail" }, true) : toast("V prototypu jde otevřít jen prosinec"));
export const homeShare = (m: Month): number => (m.total ? m.home.cost / m.total : 0);
export function splitBar(m: Month): HTMLElement {
  const a = h("i", { class: "home" });
  const b = h("i", { class: "public" });
  a.style.flexGrow = String(homeShare(m));
  b.style.flexGrow = String(1 - homeShare(m));
  return h("span", { class: "split", "aria-hidden": "true" }, homeShare(m) ? a : null, homeShare(m) < 1 ? b : null);
}
export const share = (): void => toast("Vyúčtování se v prototypu nesdílí");
export const MODE_FIELDS: Record<typeof S.mode, [Field, string][]> = {
  pct: [["p1", "Baterie před nabitím (%)"], ["p2", "Baterie po nabití (%)"]],
  kwh: [["kwh", "Odečteno (kWh)"]],
  meter: [["start", "Elektroměr od (kWh)"], ["end", "Elektroměr do (kWh)"]],
};
export const BATTERY = "Baterie 77 kWh, ztráty 12 % · ";

// The Session editor works on the same form as Zápis; what was typed there waits in `kept`.
export let editing: Row = ROWS[2]!;
let kept: { F: typeof F; S: Partial<typeof S> } | null = null;
export function loadRow(r: Row): void {
  editing = r;
  const [, a, b] = /^(\d+) → (\d+) %/.exec(r.detail) ?? [];
  const [, operator = "", power = ""] = /([^·]+) · (\d+) kW$/.exec(r.detail) ?? [];
  Object.assign(F, F0, { date: `2026-12-${String(r.day).padStart(2, "0")}`, note: r.note, p1: a ?? "", p2: b ?? "", kwh: formatDecimal(r.kwh, 2), pkwh: formatDecimal(r.kwh, 2), place: r.place, operator: operator.trim(), power, amount: r.kind === "home" || r.estimate ? "" : String(r.cost).replace(".", ","), duration: r.estimate ? "0:34:00" : "" });
  Object.assign(S, { page: "editor", tab: "mesice", kind: r.kind, mode: a ? "pct" : "kwh", band: null, idleOpen: false });
}
export function openEditor(r: Row): void {
  kept = { F: { ...F }, S: { kind: S.kind, mode: S.mode, band: S.band, idleOpen: S.idleOpen } };
  loadRow(r);
  set({}, true);
}
export function closeEditor(): void {
  Object.assign(F, kept?.F ?? F0);
  const back = kept?.S ?? {};
  kept = null;
  set({ ...back, page: "detail", armed: false }, true);
}
/** What saving does to December, one entry per sum that changes, then Celkem. */
export function impact(): [string, number, number][] {
  const p = preview();
  if (!p) return [];
  const sums = KINDS.map(([k, label]): [string, number, number] => [label, CURRENT[k].cost, round(CURRENT[k].cost - (editing.kind === k ? editing.cost : 0) + (S.kind === k ? p.cost : 0))]);
  return [...sums.filter(([, a, b]) => Math.abs(a - b) > 0.004), ["Celkem", round(CURRENT.total), round(sums.reduce((x, y) => x + y[2], 0))]];
}
