// PROTOTYPE (throwaway, never merge): four structurally different Zápis
// layouts for Home / Public Sessions. Switch with `?variant=A|B|C|D`.
import { formatCost, formatKwh, SESSION_MODES, type SessionMode } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import { pageHeader } from "../../../app/page-header.ts";
import type { ScreenContext } from "../../../app/screen.ts";
import {
  carHint,
  dateField,
  homeFields,
  kindSwitch,
  modeSwitch,
  noteField,
  priceHint,
  publicFields,
  segmented,
  submitBlock,
} from "./parts.ts";
import { monthSums, sumText, type ProtoSession, type ProtoState } from "./state.ts";

export type VariantRender = (ctx: ScreenContext, s: ProtoState, rerender: () => void) => HTMLElement;

const amount = (x: ProtoSession): string => (x.cost === 0 ? "zdarma" : formatCost(x.cost));

// ---------------------------------------------------------------------------
// A: Druh nad způsobem. Home / Public segmented on top of the card, Home's
// mode switch under it. Month: three-row table.
export const variantA: VariantRender = (ctx, s, rerender) => {
  const now = ctx.app.context().now;
  const sums = monthSums(s, now);
  const row = (label: string, text: string, strong = false): HTMLElement =>
    h(
      "div",
      { style: `display:flex;justify-content:space-between;gap:8px;${strong ? "font-weight:600;border-top:1px solid var(--border);padding-top:4px" : ""}` },
      h("span", {}, label),
      h("span", { style: "font-variant-numeric:tabular-nums" }, text),
    );
  const month = h(
    "div",
    { class: "card", style: "padding:12px 16px" },
    h("div", { class: "field__label", style: "margin-bottom:4px" }, "Tento měsíc"),
    row("Doma", sumText(sums.home)),
    row("Veřejně", sumText(sums.public)),
    row("Celkem", sumText(sums.total), true),
  );

  const isHome = s.draft.kind === "home";
  const blocked = isHome && !s.priceSet;
  const submit = submitBlock(
    s,
    ctx,
    "Zapsat nabíjení",
    (x) => `Zapsáno ${x.kind === "home" ? "doma" : "veřejně"}: ${formatKwh(x.kwh)} · ${amount(x)}`,
    rerender,
  );
  const form = h(
    "form",
    { class: "card zapis", novalidate: true },
    kindSwitch(s, rerender, "proto-kind-big"),
    isHome ? modeSwitch(s, rerender) : null,
    dateField(s, ctx, submit.update),
    isHome ? homeFields(s, submit.update) : publicFields(s, submit.update),
    isHome && s.draft.mode === "pct" ? carHint(s, ctx) : null,
    noteField(s, isHome ? "" : "např. Ionity D1"),
    submit.element,
    blocked ? priceHint(ctx, "Nejdřív nastavte cenu za kWh (veřejné nabíjení jde zapsat i bez ní)") : null,
  );
  return h("div", {}, month, form);
};

// ---------------------------------------------------------------------------
// B: Jeden přepínač. One 2×2 choice of four ways to log (3× Home + Public).
// Month: the total big, the split as a small line. No Car shown.
const B_OPTIONS: readonly { value: string; label: string }[] = [
  ...SESSION_MODES.map(({ mode, label }) => ({ value: `home:${mode}`, label: `Doma · ${label}` })),
  { value: "public", label: "Veřejně · účtenka" },
];

export const variantB: VariantRender = (ctx, s, rerender) => {
  const sums = monthSums(s, ctx.app.context().now);
  const month = h(
    "div",
    { style: "margin:0 0 16px" },
    h("p", { class: "zapis__month", style: "margin:0" }, "Tento měsíc celkem: ", h("strong", {}, sumText(sums.total))),
    h(
      "p",
      { class: "card__hint", style: "margin:2px 0 0" },
      `z toho doma ${formatCost(sums.home.cost)} · veřejně ${formatCost(sums.public.cost)}`,
    ),
  );

  const current = s.draft.kind === "public" ? "public" : `home:${s.draft.mode}`;
  const choice = segmented("Co zapisuji", B_OPTIONS, current, (value) => {
    if (value === "public") s.draft.kind = "public";
    else {
      s.draft.kind = "home";
      s.draft.mode = value.slice(5) as SessionMode;
    }
    rerender();
  });
  choice.style.gridTemplateColumns = "1fr 1fr";
  choice.classList.add("proto-grid-switch");

  const isHome = s.draft.kind === "home";
  const submit = submitBlock(
    s,
    ctx,
    isHome ? "Zapsat domácí nabíjení" : "Zapsat veřejné nabíjení",
    (x) => `Zapsáno: ${formatKwh(x.kwh)} · ${amount(x)} (${x.kind === "home" ? "doma" : "veřejně"})`,
    rerender,
  );
  const form = h(
    "form",
    { class: "card zapis", novalidate: true },
    choice,
    h("div", { class: "zapis__row" }, dateField(s, ctx, submit.update), noteField(s)),
    isHome ? homeFields(s, submit.update) : publicFields(s, submit.update),
    submit.element,
    isHome && !s.priceSet ? priceHint(ctx) : null,
  );
  return h("div", {}, month, form);
};

// ---------------------------------------------------------------------------
// C: Nejdřív volba. Two big tiles that are both the month split and the
// entry point; tapping one opens its form, which closes after logging.
export const variantC: VariantRender = (ctx, s, rerender) => {
  const sums = monthSums(s, ctx.app.context().now);
  if (!s.chosen) {
    const tile = (kind: "home" | "public", title: string, sub: string, hint: string | null): HTMLElement => {
      const sum = kind === "home" ? sums.home : sums.public;
      const button = h(
        "button",
        { type: "button", class: "card proto-tile" },
        h("span", { class: "proto-tile__title" }, title),
        h("span", { class: "proto-tile__sum" }, formatCost(sum.cost)),
        h("span", { class: "card__hint", style: "margin:0" }, `${formatKwh(sum.kwh)} tento měsíc`),
        h("span", { class: "proto-tile__cta" }, hint ?? sub),
      );
      button.addEventListener("click", () => {
        if (hint) return ctx.nav.selectTab("nastaveni");
        s.draft.kind = kind;
        s.chosen = true;
        rerender();
      });
      return button;
    };
    return h(
      "div",
      {},
      h(
        "div",
        { class: "proto-tiles" },
        tile("home", "Doma", "＋ Zapsat", s.priceSet ? null : "Nejdřív nastavte cenu →"),
        tile("public", "Veřejně", "＋ Zapsat", null),
      ),
      h("p", { class: "zapis__month", style: "text-align:center" }, "Celkem tento měsíc: ", h("strong", {}, sumText(sums.total))),
    );
  }

  const isHome = s.draft.kind === "home";
  const close = h("button", { class: "zapis__link", type: "button" }, "zrušit");
  close.addEventListener("click", () => {
    s.chosen = false;
    rerender();
  });
  const submit = submitBlock(
    s,
    ctx,
    "Zapsat",
    (x) => `${x.kind === "home" ? "Domácí" : "Veřejné"} nabíjení zapsáno: ${formatKwh(x.kwh)} · ${amount(x)}`,
    rerender,
  );
  return h(
    "form",
    { class: "card zapis", novalidate: true },
    h(
      "div",
      { style: "display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px" },
      h("h2", { class: "card__title", style: "margin:0" }, isHome ? "Nabíjení doma" : "Veřejné nabíjení"),
      close,
    ),
    isHome ? modeSwitch(s, rerender) : null,
    isHome ? homeFields(s, submit.update) : publicFields(s, submit.update),
    isHome && s.draft.mode === "pct" ? carHint(s, ctx) : null,
    h("div", { class: "zapis__row" }, dateField(s, ctx, submit.update), noteField(s)),
    submit.element,
  );
};

// ---------------------------------------------------------------------------
// D: Veřejné jako vedlejší akce. Zápis stays the Home form (as today);
// Public is a secondary button opening its own full-screen page.
// Month: three chips in a row.
export const variantD: VariantRender = (ctx, s, rerender) => {
  const sums = monthSums(s, ctx.app.context().now);
  const chip = (label: string, cost: number, kwh: number, strong = false): HTMLElement =>
    h(
      "div",
      { class: "proto-chip", style: strong ? "border-color:var(--accent)" : "" },
      h("span", { class: "field__label" }, label),
      h("strong", {}, formatCost(cost)),
      h("span", { class: "card__hint", style: "margin:0" }, formatKwh(kwh)),
    );
  const month = h(
    "div",
    { class: "proto-chips" },
    chip("Doma", sums.home.cost, sums.home.kwh),
    chip("Veřejně", sums.public.cost, sums.public.kwh),
    chip("Celkem", sums.total.cost, sums.total.kwh, true),
  );

  s.draft.kind = "home";
  const submit = submitBlock(s, ctx, "Zapsat nabíjení doma", (x) => `Zapsáno: ${formatKwh(x.kwh)} · ${amount(x)}`, rerender);
  const homeCard = s.priceSet
    ? h(
        "form",
        { class: "card zapis", novalidate: true },
        h("h2", { class: "card__title" }, "Nabíjení doma"),
        modeSwitch(s, rerender),
        dateField(s, ctx, submit.update),
        homeFields(s, submit.update),
        s.draft.mode === "pct" ? carHint(s, ctx) : null,
        noteField(s),
        submit.element,
      )
    : h("div", { class: "card" }, h("h2", { class: "card__title" }, "Nabíjení doma"), priceHint(ctx));

  const publicButton = h("button", { class: "button", type: "button", style: "width:100%" }, "＋ Zapsat veřejné nabíjení");
  publicButton.addEventListener("click", () => {
    s.draft.kind = "public";
    ctx.nav.push({ render: (pageCtx) => publicPage(pageCtx, s) });
  });
  return h("div", {}, month, homeCard, publicButton);
};

function publicPage(ctx: ScreenContext, s: ProtoState): HTMLElement {
  const submit = submitBlock(
    s,
    ctx,
    "Uložit",
    (x) => `Veřejné nabíjení zapsáno: ${formatKwh(x.kwh)} · ${amount(x)}`,
    () => {
      s.draft.kind = "home";
      ctx.nav.back();
    },
  );
  return h(
    "div",
    {},
    pageHeader(ctx, "Veřejné nabíjení"),
    h(
      "form",
      { class: "screen", novalidate: true },
      h("p", { class: "card__hint", style: "margin:0 0 12px" }, "Opište z účtenky nebo z aplikace nabíjecí sítě."),
      publicFields(s, submit.update),
      dateField(s, ctx, submit.update),
      noteField(s, "např. Ionity D1"),
      submit.element,
    ),
  );
}

export const VARIANTS = [
  { key: "A", name: "Druh nad způsobem", render: variantA },
  { key: "B", name: "Jeden přepínač 2×2", render: variantB },
  { key: "C", name: "Nejdřív volba", render: variantC },
  { key: "D", name: "Veřejné jako vedlejší", render: variantD },
] as const;
