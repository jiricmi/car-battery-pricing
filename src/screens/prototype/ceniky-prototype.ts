// PROTOTYPE (#134), throwaway: the Ceníky tab, "what does it cost here and how
// long can I stay". Four variants via ?variant=A|B|C|D, simulated time via ?now=.
import "./ceniky-prototype.css";
import { chip, chipRow } from "../../app/chip.ts";
import { h, unbroken } from "../../app/dom.ts";
import { rowButton, rowText, rowTitle } from "../../app/row.ts";
import type { ScreenContext, TabScreen } from "../../app/screen.ts";
import { operatorPriceListsPage } from "../nastaveni/operator-price-lists-page.ts";
import { operatorNow, operatorsByUse, type BandNow, type OperatorNow } from "./rates-now.ts";

const VARIANTS = { A: "Bloky", B: "Jedno pásmo", C: "Tabule", D: "Modré bloky" } as const;
type Variant = keyof typeof VARIANTS;
const TIMES = ["", "2026-12-31T14:00", "2026-12-31T19:00", "2026-12-31T21:00", "2027-01-02T10:00"];

// In memory only.
let picked: string | null = null;
let pickedBand = 0;

export const cenikyPrototype: TabScreen = {
  tab: "ceniky",
  label: "Ceníky",
  icon: "tag",
  render(ctx) {
    const operators = operatorsByUse(ctx.app.doc);
    const operator = picked ?? operators[0]!;
    const data = operatorNow(ctx.app.doc, operator, simulatedNow());
    const pick = (name: string): void => {
      picked = name;
      pickedBand = 0;
      ctx.nav.refresh();
    };
    const view = { A: variantA, B: variantB, C: variantC, D: variantD }[variant()];
    const screen = h(
      "section",
      { class: "screen" },
      h("h1", {}, "Ceníky"),
      chipRow(...operators.map((name) => chip(name, name === operator, () => pick(name)))),
      data.idle && h("p", {}, h("strong", {}, unbroken(data.idle))),
      data.bands.length === 0 ? h("p", {}, "Dnes žádný ceník neplatí.") : view(ctx, data),
      data.upcoming && h("p", { class: "hint" }, unbroken(data.upcoming)),
      rowButton(
        () => ctx.nav.push(operatorPriceListsPage(operator)),
        rowTitle(`Tarif ${data.plan}`),
        rowText("Změnit tarif nebo upravit ceník"),
      ),
      import.meta.env.DEV && switcher(ctx),
    );
    refreshWhileShown(ctx, screen);
    return screen;
  },
};

/** A: a block per Price band, the price first, the time as a sentence. */
function variantA(_ctx: ScreenContext, { bands }: OperatorNow): HTMLElement {
  return h(
    "div",
    { class: "pl-blocks" },
    ...bands.map((band) =>
      h(
        "div",
        { class: "pl-block" },
        h("h2", {}, band.name),
        price(band),
        band.later && h("p", { class: "hint" }, laterText(band)),
        h("p", {}, ...stay(band)),
      ),
    ),
  );
}

/** D: A with the blocks filled blue like B's display. */
function variantD(ctx: ScreenContext, data: OperatorNow): HTMLElement {
  const blocks = variantA(ctx, data);
  blocks.classList.add("pl-blocks--blue");
  data.bands.forEach((band, index) => {
    if (!band.freeUntil) return;
    blocks.children[index]!.lastElementChild!.replaceWith(
      h(
        "p",
        { class: "pl-stay" },
        h("span", {}, "Zdarma do ", h("strong", { class: "pl-stay__time" }, band.freeUntil)),
        h("span", {}, unbroken(`${band.freeFor}, pak ${band.fee}`)),
      ),
    );
  });
  return blocks;
}

/** B: one Price band in the blue display, the others a tap away. */
function variantB(ctx: ScreenContext, { bands }: OperatorNow): HTMLElement {
  const band = bands[pickedBand] ?? bands[0]!;
  return h(
    "div",
    { class: "stack" },
    bands.length > 1 &&
      chipRow(
        ...bands.map((each, index) =>
          chip(each.name, each === band, () => {
            pickedBand = index;
            ctx.nav.refresh();
          }),
        ),
      ),
    h(
      "div",
      { class: "pl-display" },
      price(band),
      band.later && h("p", {}, laterText(band)),
      h("p", { class: "pl-display__label" }, band.freeUntil ? "Stát můžete zdarma do" : "Poplatek za stání"),
      h("p", { class: "pl-big" }, band.freeUntil ?? "neuvádí"),
      band.freeUntil && h("p", {}, unbroken(`${band.freeFor} od teď, pak ${band.fee}`)),
    ),
  );
}

/** C: a departure board, every band's price and time in one table. */
function variantC(_ctx: ScreenContext, { bands }: OperatorNow): HTMLElement {
  return h(
    "table",
    { class: "pl-board" },
    h("thead", {}, h("tr", {}, h("th", {}, "Kč/kWh"), h("th", {}, "Zdarma do"))),
    ...bands.map((band) =>
      h(
        "tbody",
        {},
        h("tr", {}, h("th", { colspan: "2", class: "pl-board__name" }, band.name)),
        h(
          "tr",
          {},
          h("td", {}, h("span", { class: "pl-board__value" }, band.price), band.later && h("span", { class: "hint" }, laterText(band))),
          h(
            "td",
            {},
            h("span", { class: "pl-board__value" }, band.freeUntil ?? "–"),
            h("span", { class: "hint" }, band.freeUntil ? unbroken(`${band.freeFor}, pak ${band.fee}`) : "poplatek neuvádí"),
          ),
        ),
      ),
    ),
  );
}

function price(band: BandNow): HTMLElement {
  return h("p", { class: "pl-big" }, band.price, h("span", { class: "pl-unit" }, " Kč/kWh"));
}

function laterText(band: BandNow): string {
  return unbroken(`${band.night ? "noční sazba, " : ""}${band.later}`);
}

function stay(band: BandNow): (string | Node)[] {
  if (!band.freeUntil) return ["Poplatek za minuty neuvádí."];
  return ["Zdarma do ", h("strong", {}, band.freeUntil), unbroken(` (${band.freeFor}), pak ${band.fee}`)];
}

// --- Prototype controls ---

function param(name: string): string {
  return new URLSearchParams(location.search).get(name) ?? "";
}

function variant(): Variant {
  const value = param("variant");
  return value in VARIANTS ? (value as Variant) : "A";
}

function simulatedNow(): Date {
  const now = param("now") ? new Date(param("now")) : new Date();
  return Number.isNaN(now.getTime()) ? new Date() : now;
}

function setParam(ctx: ScreenContext, name: string, value: string): void {
  const params = new URLSearchParams(location.search);
  if (value) params.set(name, value);
  else params.delete(name);
  history.replaceState(null, "", `?${params}`);
  ctx.nav.refresh();
}

function switcher(ctx: ScreenContext): HTMLElement {
  const keys = Object.keys(VARIANTS) as Variant[];
  const cycle = (step: number): void =>
    setParam(ctx, "variant", keys[(keys.indexOf(variant()) + step + keys.length) % keys.length]!);
  const control = (label: string, name: string, onTap: () => void): HTMLElement => {
    const element = h("button", { type: "button", "aria-label": name }, label);
    element.addEventListener("click", onTap);
    return element;
  };
  const time = param("now");
  return h(
    "div",
    { class: "pl-switcher" },
    control("←", "Předchozí varianta", () => cycle(-1)),
    h("span", {}, `${variant()} (${VARIANTS[variant()]})`),
    control("→", "Další varianta", () => cycle(1)),
    control(time ? time.slice(5).replace("T", " ") : "čas: teď", "Simulovaný čas", () =>
      setParam(ctx, "now", TIMES[(TIMES.indexOf(time) + 1) % TIMES.length]!),
    ),
  );
}

/** "Zdarma do" moves with the clock. */
function refreshWhileShown(ctx: ScreenContext, screen: HTMLElement): void {
  const minute = new Date().getMinutes();
  const timer = setInterval(() => {
    if (!screen.isConnected) clearInterval(timer);
    else if (new Date().getMinutes() !== minute) ctx.nav.refresh();
  }, 1000);
}
