// PROTOTYPE (ticket #114, throwaway, never merge). Three variants of reading
// a Receipt in Zápis → Veřejně, `?variant=A|B|C`, dev server only.
// No OCR here: the pink bar picks which Receipt gets "read".
//  A: one button, the form is overwritten, a summary on top, undo.
//  B: two buttons, results under each field, typed values kept.
//  C: one button, a bottom sheet to check the values before they're filled in.
import "./receipt-flow.css";
import { emptyPublicDetails, formatTyped, localDate, RATED_POWER_PICKS } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import type { ScreenContext } from "../../../app/screen.ts";
import type { ZapisDraft } from "../draft.ts";

const FIELDS = [
  ["date", "Datum"],
  ["publicKwh", "Nabito"],
  ["amount", "Zaplaceno"],
  ["place", "Místo"],
  ["operator", "Provozovatel"],
  ["power", "Výkon stanice"],
] as const;
type Key = (typeof FIELDS)[number][0];
type Found = { value: string; from: "receipt" | "history" } | { missing: string };
type Reading = Record<Key, Found>;
type Scenario = { name: string; reading?: Reading; error?: string };

const r = (value: string): Found => ({ value, from: "receipt" });
const past = (value: string): Found => ({ value, from: "history" });
const no = (missing: string): Found => ({ missing });
const day = localDate(new Date(Date.now() - 2 * 864e5));

const SCENARIOS: Scenario[] = [
  { name: "Bez částky (PRE)", reading: { date: r(day), publicKwh: r("19,24"), amount: no("Částka na dokladu není."), place: r("Zelený park"), operator: r("PRE"), power: r("22") } },
  { name: "Vše kromě výkonu (E.ON)", reading: { date: r(day), publicKwh: r("40,95"), amount: r("409,47"), place: r("E.ON Kaufland Horní Lhota"), operator: r("E.ON"), power: no("Výkon stanice na dokladu není.") } },
  { name: "Doplněno z historie", reading: { date: r(day), publicKwh: r("41"), amount: no("Částka na dokladu není."), place: r("Humpolec, Shell u D1"), operator: past("Shell"), power: past("150") } },
  { name: "Nejasné hodnoty", reading: { date: no("Datum na dokladu je v budoucnosti."), publicKwh: no("Na dokladu je víc různých hodnot kWh."), amount: r("294,12"), place: no("Název stanice se nepodařilo poznat."), operator: r("ČEZ"), power: no("Výkon stanice na dokladu není.") } },
  { name: "Chyba: žádný text", error: "Na obrázku se nepodařilo přečíst žádné údaje o nabíjení. Zkuste ostřejší snímek, nebo je vyplňte ručně." },
  { name: "Chyba: víc nabíjení", error: "Na dokladu je víc nabíjení. Zapište je po jednom, třeba ze snímku detailu v aplikaci." },
  { name: "Chyba: PDF s heslem", error: "PDF je chráněný heslem. Pořiďte snímek obrazovky otevřeného dokladu a vyberte ten." },
  { name: "Chyba: nejde otevřít", error: "Soubor se nepodařilo otevřít. Vyberte obrázek nebo PDF." },
];
const VARIANTS = { A: "souhrn nahoře", B: "u polí", C: "kontrola předem" } as const;
type Variant = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Variant[];

type State =
  | { phase: "idle" }
  | { phase: "choose" }
  | { phase: "reading" }
  | { phase: "error"; text: string }
  | { phase: "review"; reading: Reading; own: Set<Key> }
  | { phase: "done"; reading: Reading; before: ZapisDraft; kept: Set<Key> };
let state: State = { phase: "idle" };
let scenario = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

const variant = (): Variant => {
  const key = new URLSearchParams(location.search).get("variant") as Variant | null;
  return key && KEYS.includes(key) ? key : "A";
};
const today = (): string => localDate(new Date());
const NOTE =
  "Text čte Google ML Kit přímo v telefonu, doklad se nikam neodesílá. Služby Google Play při tom Googlu posílají anonymní statistiky použití.";

function get(draft: ZapisDraft, key: Key): string {
  if (key === "date") return draft.date === today() ? "" : draft.date;
  if (key === "publicKwh" || key === "amount") return draft[key].trim();
  return draft.details[key].trim();
}
function set(draft: ZapisDraft, key: Key, value: string): void {
  if (key === "date" || key === "publicKwh" || key === "amount") draft[key] = value;
  else if (key === "power")
    draft.details = { ...draft.details, power: value, powerOther: !RATED_POWER_PICKS.some((pick) => formatTyped(pick) === value) };
  else if (key === "operator") draft.details = { ...draft.details, operator: value, operatorOther: false };
  else draft.details = { ...draft.details, place: value };
}
function show(key: Key, value: string): string {
  if (key === "date") return value.split("-").reverse().map(Number).join(". ");
  return value + (key === "publicKwh" ? " kWh" : key === "amount" ? " Kč" : key === "power" ? " kW" : "");
}
const copy = (draft: ZapisDraft): ZapisDraft => ({ ...draft, details: { ...draft.details } });

export type ReceiptPrototype = {
  bar: HTMLElement;
  top: HTMLElement;
  /** After the kind's fields are drawn: B's hints. */
  decorate: (form: HTMLElement) => void;
};

export function receiptPrototype(ctx: ScreenContext, draft: ZapisDraft): ReceiptPrototype {
  if (!started) {
    started = true;
    draft.kind = "public";
  }
  const go = (next: State): void => {
    clearTimeout(timer);
    state = next;
    ctx.nav.refresh();
  };
  const button = (label: string, onClick: () => void, cls = "button"): HTMLElement => {
    const element = h("button", { type: "button", class: cls }, label);
    element.addEventListener("click", onClick);
    return element;
  };

  const read = (): void => {
    go({ phase: "reading" });
    timer = setTimeout(() => {
      const { reading, error } = SCENARIOS[scenario]!;
      if (!reading) return go({ phase: "error", text: error ?? "" });
      if (variant() === "C") return go({ phase: "review", reading, own: new Set() });
      const before = copy(draft);
      const kept = new Set<Key>();
      for (const [key] of FIELDS) {
        const found = reading[key];
        if (!("value" in found)) continue;
        const typed = get(draft, key);
        const keep = typed !== "" && typed !== found.value && (variant() === "B" || found.from === "history");
        if (keep) kept.add(key);
        else set(draft, key, found.value);
      }
      go({ phase: "done", reading, before, kept });
    }, 2500);
  };

  const progress = (): HTMLElement =>
    h("div", { role: "status" }, h("p", {}, "Čtu doklad…"), h("div", { class: "rf-progress" }), button("Zrušit", () => go({ phase: "idle" })));
  const note = (): HTMLElement => h("p", { class: "rf-note" }, NOTE);
  const errorBox = (text: string): HTMLElement => h("p", { class: "rf-error", role: "alert" }, text);

  function variantA(): HTMLElement {
    const start = (label: string): HTMLElement => h("div", { class: "rf-row" }, button(label, read));
    if (state.phase === "reading") return h("div", { class: "rf rf-box" }, progress());
    if (state.phase === "error") return h("div", { class: "rf rf-box" }, errorBox(state.text), start("Vybrat jiný doklad"), note());
    if (state.phase !== "done") return h("div", { class: "rf" }, start("Vyplnit z dokladu"), note());
    const { reading, before } = state;
    const names = (from: "receipt" | "history"): string =>
      FIELDS.filter(([key]) => { const f = reading[key]; return "value" in f && f.from === from; }).map(([, label]) => label).join(", ");
    const missing = FIELDS.map(([key]) => reading[key]).flatMap((f) => ("missing" in f ? [f.missing] : []));
    return h(
      "div",
      { class: "rf rf-box" },
      h("p", {}, h("strong", {}, "Vyplněno z dokladu. Zkontrolujte podle něj hodnoty.")),
      h(
        "ul",
        { class: "rf-list" },
        h("li", {}, `✓ ${names("receipt")}`),
        names("history") ? h("li", {}, `↺ ${names("history")}: podle posledního nabíjení na tomto místě`) : null,
        ...missing.map((text) => h("li", {}, `○ ${text}`)),
      ),
      h(
        "div",
        { class: "rf-row" },
        button("Vrátit zpět", () => { Object.assign(draft, before); go({ phase: "idle" }); }),
        button("Jiný doklad", read),
      ),
    );
  }

  function variantB(): HTMLElement {
    if (state.phase === "reading") return h("div", { class: "rf" }, progress());
    const details = h("details", { class: "rf-note" }, h("summary", {}, "Text čte Google ML Kit v telefonu"), NOTE);
    return h(
      "div",
      { class: "rf" },
      state.phase === "error" ? errorBox(state.text) : null,
      h("p", { class: "rf-muted" }, state.phase === "done" ? "Zkontrolujte hodnoty podle dokladu." : "Vyplnit z dokladu:"),
      h("div", { class: "rf-row" }, button("Snímek nebo fotka", read), button("PDF", read)),
      details,
    );
  }
  const anchor: Record<Key, string> = { date: "#zapis-date", publicKwh: "#zapis-publicKwh", amount: "#zapis-amount", place: "#zapis-place", operator: "#zapis-operator-label", power: "#zapis-power-label" };
  function decorate(form: HTMLElement): void {
    for (const old of form.querySelectorAll(".rf-hint")) old.remove();
    if (variant() !== "B" || state.phase !== "done" || draft.kind !== "public") return;
    const { reading, kept } = state;
    for (const [key] of FIELDS) {
      const found = reading[key];
      let hint: HTMLElement;
      if ("missing" in found) hint = h("p", { class: "rf-hint rf-hint--missing" }, `○ ${found.missing}`);
      else if (kept.has(key)) {
        const use = button("Použít", () => { set(draft, key, found.value); kept.delete(key); ctx.nav.refresh(); }, "rf-link");
        hint = h("p", { class: "rf-hint rf-hint--missing" }, `Na dokladu je ${show(key, found.value)}. `, use);
      } else hint = h("p", { class: "rf-hint rf-hint--ok" }, found.from === "history" ? "↺ Podle posledního nabíjení na tomto místě" : "✓ Z dokladu");
      const box = form.querySelector(anchor[key])?.closest(".field");
      if (box?.classList.contains("public-details__operator")) box.firstElementChild?.after(hint);
      else box?.append(hint);
    }
  }

  function variantC(): HTMLElement {
    const open = h("div", { class: "rf-row" }, button("Vyplnit z dokladu…", () => go({ phase: "choose" })));
    if (state.phase === "idle") return h("div", { class: "rf" }, open);
    if (state.phase === "done")
      return h("div", { class: "rf" }, open, h("p", { class: "rf-note" }, "Vyplněno z dokladu."));
    const close = button("Zavřít", () => go({ phase: "idle" }));
    let content: (HTMLElement | null)[];
    if (state.phase === "reading") content = [progress()];
    else if (state.phase === "review") content = review(state.reading, state.own);
    else
      content = [
        state.phase === "error" ? errorBox(state.text) : null,
        h("div", { class: "rf-row" }, button("Snímek nebo fotka", read), button("PDF nebo soubor", read)),
        note(),
        h("p", {}),
        close,
      ];
    return h("div", { class: "rf" }, open, h("div", { class: "rf-shade" }, h("div", { class: "rf-sheet", role: "dialog", "aria-label": "Doklad" }, h("h2", {}, state.phase === "review" ? "Souhlasí to s dokladem?" : "Vyplnit z dokladu"), ...content)));
  }
  function review(reading: Reading, own: Set<Key>): HTMLElement[] {
    const rows = FIELDS.map(([key, label]) => {
      const found = reading[key];
      const typed = get(draft, key);
      let cell: Node;
      if ("missing" in found) cell = h("span", { class: "rf-muted" }, typed ? `${show(key, typed)} (vaše)` : found.missing);
      else if (typed && typed !== found.value) {
        const option = (mine: boolean, text: string): HTMLElement => {
          const input = h("input", { type: "radio", name: `rf-${key}`, checked: own.has(key) === mine });
          input.addEventListener("change", () => (mine ? own.add(key) : own.delete(key)));
          return h("label", {}, input, ` ${text}`);
        };
        cell = h("div", {}, option(false, `${show(key, found.value)} (doklad)`), option(true, `${show(key, typed)} (vaše)`));
      } else
        cell = h("div", {}, h("strong", {}, show(key, found.value)), found.from === "history" ? h("div", { class: "rf-hint" }, "podle posledního nabíjení tady") : null);
      return h("tr", {}, h("th", {}, label), h("td", {}, cell));
    });
    const fill = button("Vyplnit formulář", () => {
      const before = copy(draft);
      for (const [key] of FIELDS) {
        const found = reading[key];
        if ("value" in found && !own.has(key)) set(draft, key, found.value);
      }
      go({ phase: "done", reading, before, kept: new Set() });
    }, "button button--primary");
    return [h("table", { class: "rf-table" }, ...rows), h("div", { class: "rf-row" }, button("Zrušit", () => go({ phase: "idle" })), fill)];
  }

  function bar(): HTMLElement {
    const step = (by: number): void => {
      const url = new URL(location.href);
      url.searchParams.set("variant", KEYS[(KEYS.indexOf(variant()) + by + KEYS.length) % KEYS.length]!);
      history.replaceState(null, "", url);
      Object.assign(draft, { date: today(), publicKwh: "", amount: "", details: emptyPublicDetails() });
      go({ phase: "idle" });
    };
    const select = h("select", { "aria-label": "Jaký doklad se přečte" }, ...SCENARIOS.map((s, i) => h("option", { value: String(i), selected: i === scenario }, s.name)));
    select.addEventListener("change", () => (scenario = Number(select.value)));
    return h("div", { class: "rf-bar" }, button("←", () => step(-1), ""), `${variant()} (${VARIANTS[variant()]})`, button("→", () => step(1), ""), select);
  }

  return { bar: bar(), top: { A: variantA, B: variantB, C: variantC }[variant()](), decorate };
}

export function resetReceiptPrototype(): void {
  state = { phase: "idle" };
}
