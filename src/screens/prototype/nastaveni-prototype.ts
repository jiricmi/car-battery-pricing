// PROTOTYPE (ticket #131, throwaway, never merge). Nastavení → Ceníky: the
// bundled Price lists by validity, the user's plan, edits and new versions.
import "./prototype.css";
import { formatTyped, localDate } from "../../core/index.ts";
import { chip, chipRow } from "../../app/chip.ts";
import { h } from "../../app/dom.ts";
import { field } from "../../app/field.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { addVersion, bandTerms, listFor, num, OPERATORS, originalOf, plansOf, price, shiftDay, store, validity, versionsOf, type PriceList } from "./price-lists.ts";

const tap = <T extends HTMLElement>(el: T, onTap: () => void): T => {
  el.addEventListener("click", onTap);
  return el;
};
const today = (): string => localDate(new Date());
const mark = (l: PriceList) => (l.edited ? h("span", { class: "pl-badge" }, l.edited === "own" ? "vlastní" : "upraveno") : null);

export function priceListsSection(ctx: ScreenContext): HTMLElement {
  return h("section", { class: "card" },
    h("h2", { class: "card__title" }, "Ceníky veřejného nabíjení"),
    ...OPERATORS.map((operator) => {
      const now = listFor(operator, today());
      const next = versionsOf(operator).find((l) => l.validFrom > today());
      return tap(h("button", { type: "button", class: "pl-row" },
        h("span", { class: "pl-row__name" }, `${operator} ${store.plan[operator]} `, now ? mark(now) : null),
        h("span", { class: "pl-row__go" }, "›"),
        h("small", {}, now ? `${now.bands.map((b) => price(b.pricePerKwh)).join(" / ")} Kč/kWh · platí ${validity(now)}` : "Dnes žádný neplatí"),
        next ? h("small", { class: "pl-row__next" }, `Nový ceník ${validity(next)}`) : null,
      ), () => ctx.nav.push(operatorPage(operator)));
    }),
    h("p", { class: "card__hint" }, "Ceníky jsou součástí appky a obnoví se s její novou verzí. Použije se ten, který platil v den nabíjení."));
}

function operatorPage(operator: string): Page {
  return {
    render(ctx) {
      const plans = plansOf(operator);
      const add = tap(h("button", { type: "button", class: "button" }, "＋ Nový ceník od…"), () => {
        const base = versionsOf(operator)[0]!;
        const from = [shiftDay(today(), 1), shiftDay(base.validFrom || today(), 1)].sort()[1]!;
        ctx.nav.push(editPage({ ...structuredClone(base), validFrom: from, validTo: null, source: null, edited: "own" }, true));
      });
      return h("section", {}, pageHeader(ctx, `Ceník ${operator}`),
        h("div", { class: "screen" },
          plans.length === 1 ? h("p", { class: "field__hint" }, plans[0]!.planNote) : null,
          plans.length > 1
            ? h("div", { class: "card" }, h("div", { class: "field__label" }, "Váš tarif"),
                chipRow(...plans.map((p) => chip(p.plan, store.plan[operator] === p.plan, () => {
                  store.plan[operator] = p.plan;
                  ctx.nav.refresh();
                }))),
                h("p", { class: "field__hint" }, plans.find((p) => p.plan === store.plan[operator])!.planNote),
                h("p", { class: "field__hint" }, "V Zápisu se počítá s tímto tarifem. Měsíční poplatek se do ceny nabíjení nezapočítává."))
            : null,
          ...versionsOf(operator).map((list) => versionCard(ctx, list)),
          add));
    },
  };
}

function versionCard(ctx: ScreenContext, list: PriceList): HTMLElement {
  const state = list.validFrom > today() ? "bude platit" : list.validTo && list.validTo < today() ? "už neplatí" : "platí teď";
  return h("div", { class: "card" },
    h("h2", { class: "card__title" }, `${validity(list)} `, h("small", { class: "pl-state" }, state), " ", mark(list)),
    ...list.bands.map((b) => h("div", { class: "pl-band" }, h("strong", {}, b.name), h("small", {}, bandTerms(b)),
      b.night ? h("small", {}, `V noci ${b.night.from}–${b.night.to}: ${price(b.night.pricePerKwh)} Kč/kWh, ${price(b.night.feePerMinute)} Kč/min. Odhad počítá s denní sazbou.`) : null)),
    h("div", { class: "pl-actions" },
      tap(h("button", { type: "button", class: "button" }, "Upravit"), () => ctx.nav.push(editPage(list, false))),
      list.edited === "edited" ? tap(h("button", { type: "button", class: "button" }, "Vrátit původní"), () => {
        const from = originalOf(list);
        if (from) Object.assign(list, structuredClone(from), { edited: undefined, validTo: list.validTo });
        ctx.nav.refresh();
      }) : null),
    h("details", { class: "pl-json" }, h("summary", {}, "Jak je uložený (JSON)"), h("pre", {}, JSON.stringify(list, null, 2))));
}

function editPage(list: PriceList, isNew: boolean): Page {
  return {
    render(ctx) {
      const from = h("input", { class: "field__input", id: "pl-from", type: "date", value: list.validFrom });
      const cell = (id: string, label: string, value: number) => {
        const input = h("input", { class: "field__input", id, inputmode: "decimal", value: formatTyped(value) });
        return { input, element: field(id, label, input) };
      };
      const rows = list.bands.map((b, i) => ({
        price: cell(`pl-p${i}`, "Kč/kWh", b.pricePerKwh),
        free: cell(`pl-m${i}`, "Min zdarma", b.freeMinutes),
        fee: cell(`pl-f${i}`, "Kč/min pak", b.feePerMinute),
      }));
      const save = tap(h("button", { type: "button", class: "button button--primary" }, "Uložit"), () => {
        const bands = list.bands.map((b, i) => ({ ...b, pricePerKwh: num(rows[i]!.price.input.value) ?? b.pricePerKwh, freeMinutes: num(rows[i]!.free.input.value) ?? b.freeMinutes, feePerMinute: num(rows[i]!.fee.input.value) ?? b.feePerMinute }));
        if (isNew) {
          const newest = versionsOf(list.operator)[0]!;
          if (from.value <= newest.validFrom) return showToast("Musí začínat později než poslední ceník.", "error");
          addVersion({ ...list, bands, validFrom: from.value });
        } else Object.assign(list, { bands, edited: list.edited ?? "edited" });
        ctx.nav.back();
      });
      return h("section", {}, pageHeader(ctx, isNew ? "Nový ceník" : "Upravit ceník", save),
        h("div", { class: "screen" },
          isNew ? h("div", { class: "card" }, field("pl-from", "Platí od", from), h("p", { class: "field__hint" }, "Dosavadní ceník skončí den předtím.")) : null,
          ...list.bands.map((b, i) => h("div", { class: "card" }, h("h2", { class: "card__title" }, b.name),
            h("div", { class: "pl-cells" }, rows[i]!.price.element, rows[i]!.free.element, rows[i]!.fee.element))),
          h("p", { class: "card__hint" }, "Změna neovlivní už zapsaná nabíjení.")));
    },
  };
}
