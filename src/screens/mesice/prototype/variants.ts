// PROTOTYPE (throwaway, never merge): four Měsíce + month detail variants.
import { currentMonth, formatCost, formatDay, formatKwh, formatMonth, formatPricePerKwh } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import type { ScreenContext } from "../../../app/screen.ts";
import { showToast } from "../../../app/toast.ts";
import { capitalize } from "../capitalize.ts";
import {
  last12Sums,
  protoNow,
  monthSums,
  months,
  sessionsIn,
  sums,
  type Kind,
  type ProtoSession,
  type ProtoState,
  type Sum,
  type Sums,
} from "./state.ts";

export type Variant = {
  key: string;
  name: string;
  list(ctx: ScreenContext, s: ProtoState, open: (month: string) => void): HTMLElement[];
  /** Body of the month detail; `header` = actions for the page header. */
  detail(ctx: ScreenContext, s: ProtoState, month: string): { header: HTMLElement[]; body: HTMLElement[] };
};

const KIND: Record<Kind, string> = { home: "Doma", public: "Veřejně" };
const title = (month: string): string => capitalize(formatMonth(month));
const sumText = (x: Sum): string => `${formatKwh(x.kwh)} · ${formatCost(x.cost)}`;
const costOrFree = (cost: number): string => (cost === 0 ? "zdarma" : formatCost(cost));

function statement(month: string, cls = "button"): HTMLElement {
  const b = h("button", { class: cls, type: "button" }, "Vyúčtování");
  b.addEventListener("click", () => showToast(`PROTOTYP: sdílení CSV za ${formatMonth(month)}`));
  return b;
}

/** Set by the month detail: opens the Session editor prototype (ticket #52). */
export let editorHook: ((x: ProtoSession) => void) | null = null;
export function setEditorHook(hook: ((x: ProtoSession) => void) | null): void {
  editorHook = hook;
}

function openEditor(x: ProtoSession): void {
  if (editorHook) return editorHook(x);
  showToast(`PROTOTYP: editor nabíjení ${formatDay(x.date)} (${KIND[x.kind]})`);
}

function tappable(cls: string, x: ProtoSession, ...children: (HTMLElement | string | null)[]): HTMLElement {
  const b = h("button", { class: cls, type: "button" }, ...children);
  b.addEventListener("click", () => openEditor(x));
  return h("li", {}, b);
}

function monthButton(cls: string, month: string, open: (m: string) => void, ...children: (HTMLElement | string | null)[]): HTMLElement {
  const b = h("button", { class: cls, type: "button" }, ...children);
  b.addEventListener("click", () => open(month));
  return h("li", {}, b);
}

const badge = (kind: Kind): HTMLElement => h("span", { class: `proto-badge proto-badge--${kind}` }, KIND[kind]);

/** Doma / Veřejně / Celkem × kWh / Kč. */
function sumsTable(x: Sums): HTMLElement {
  const row = (label: string, v: Sum, cls = ""): HTMLElement =>
    h("tr", { class: cls }, h("th", {}, label), h("td", {}, formatKwh(v.kwh)), h("td", {}, formatCost(v.cost)));
  return h(
    "table",
    { class: "proto-sums" },
    h("tbody", {}, row("Doma", x.home), row("Veřejně", x.public), row("Celkem", x.total, "proto-sums__total")),
  );
}

/** Home "51,74 kWh × 4,03 Kč/kWh = 208,51 Kč"; Public per variant. */
const homeLine = (x: ProtoSession): string =>
  `${formatKwh(x.kwh)} × ${formatPricePerKwh(x.price ?? 0)} = ${formatCost(x.cost)}`;

// ───────────────────────────── A: table ─────────────────────────────

const A: Variant = {
  key: "A",
  name: "Tabulka + odznak druhu",
  list(ctx, s, open) {
    const now = ctx.app.context().now;
    const m0 = months(s).find((m) => m === currentMonth(now));
    return [
      m0
        ? h("div", { class: "card" }, h("p", { class: "card__title" }, "Tento měsíc"), sumsTable(monthSums(s, m0)))
        : null,
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-a-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h("span", { class: "month-row__total" }, formatCost(x.total.cost)),
            h("span", { class: "proto-a-row__part" }, `Doma ${sumText(x.home)}`),
            h("span", { class: "proto-a-row__part" }, `Veřejně ${sumText(x.public)}`),
          );
        }),
      ),
    ].filter((e) => e !== null) as HTMLElement[];
  },
  detail(_ctx, s, month) {
    const list = sessionsIn(s, month);
    return {
      header: [],
      body: [
        h("div", { class: "card" }, sumsTable(sums(list)), h("div", { class: "proto-mt" }, statement(month, "button proto-full"))),
        h(
          "ul",
          { class: "session-list" },
          ...list.map((x) =>
            tappable(
              "session-row session-row--button",
              x,
              h("span", { class: "session-row__head" }, h("span", {}, formatDay(x.date)), badge(x.kind)),
              x.detail ? h("span", { class: "session-row__detail" }, x.detail) : null,
              h(
                "span",
                { class: "session-row__cost" },
                x.kind === "home"
                  ? homeLine(x)
                  : x.cost === 0
                    ? `${formatKwh(x.kwh)} · zdarma`
                    : `${formatKwh(x.kwh)} · ${formatCost(x.cost)} · ${formatPricePerKwh(x.cost / x.kwh)}`,
              ),
              x.note ? h("span", { class: "session-row__note" }, x.note) : null,
            ),
          ),
        ),
      ],
    };
  },
};

// ──────────────────────────── B: columns ────────────────────────────

const col = (label: string, v: Sum, cls = ""): HTMLElement =>
  h(
    "span",
    { class: `proto-col ${cls}` },
    h("span", { class: "proto-col__label" }, label),
    h("span", { class: "proto-col__cost" }, formatCost(v.cost)),
    h("span", { class: "proto-col__kwh" }, formatKwh(v.kwh)),
  );

const B: Variant = {
  key: "B",
  name: "Tři sloupce, seskupený detail",
  list(_ctx, s, open) {
    return [
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "proto-b-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h(
              "span",
              { class: "proto-cols" },
              col("Doma", x.home),
              col("Veřejně", x.public),
              col("Celkem", x.total, "proto-col--total"),
            ),
          );
        }),
      ),
    ];
  },
  detail(_ctx, s, month) {
    const x = monthSums(s, month);
    const group = (kind: Kind, v: Sum): HTMLElement[] => {
      const list = sessionsIn(s, month, kind);
      return [
        h(
          "h2",
          { class: "proto-group" },
          h("span", {}, KIND[kind]),
          h("span", { class: "proto-group__sum" }, list.length ? sumText(v) : ""),
        ),
        list.length === 0
          ? h("p", { class: "screen__empty" }, kind === "home" ? "Doma se tento měsíc nenabíjelo." : "Žádné veřejné nabíjení.")
          : h(
              "ul",
              { class: "session-list" },
              ...list.map((it) =>
                tappable(
                  "session-row session-row--button",
                  it,
                  h(
                    "span",
                    { class: "proto-b-head" },
                    h("span", {}, formatDay(it.date)),
                    h("span", { class: "proto-b-head__cost" }, costOrFree(it.cost)),
                  ),
                  h(
                    "span",
                    { class: "session-row__detail" },
                    kind === "home"
                      ? [it.detail, `${formatKwh(it.kwh)} × ${formatPricePerKwh(it.price ?? 0)}`].filter(Boolean).join(" · ")
                      : it.cost === 0
                        ? formatKwh(it.kwh)
                        : `${formatKwh(it.kwh)} za ${formatPricePerKwh(it.cost / it.kwh)}`,
                  ),
                  it.note ? h("span", { class: "session-row__note" }, it.note) : null,
                ),
              ),
            ),
      ];
    };
    return {
      header: [statement(month)],
      body: [
        ...group("home", x.home),
        ...group("public", x.public),
        h(
          "div",
          { class: "card proto-b-total" },
          h("span", {}, "Celkem"),
          h("span", { class: "proto-b-total__v" }, formatCost(x.total.cost), h("small", {}, formatKwh(x.total.kwh))),
        ),
      ],
    };
  },
};

// ───────────────────────────── C: bar ──────────────────────────────

export function splitBar(x: Sums, by: "cost" | "kwh" = "cost"): HTMLElement {
  if (x.total.kwh === 0) return h("span", { class: "proto-bar" });
  const pct = x.total[by] > 0 ? (x.home[by] / x.total[by]) * 100 : x.home.kwh > 0 ? 100 : 0;
  return h(
    "span",
    { class: "proto-bar" },
    h("span", { class: "proto-bar__home", style: `width:${pct}%` }),
    h("span", { class: "proto-bar__public", style: `width:${100 - pct}%` }),
  );
}

const legend = (kind: Kind, v: Sum, withKwh: boolean): HTMLElement =>
  h(
    "span",
    { class: "proto-legend" },
    h("span", { class: `proto-dot proto-dot--${kind}` }),
    `${KIND[kind]} ${formatCost(v.cost)}`,
    withKwh ? h("small", {}, ` · ${formatKwh(v.kwh)}`) : null,
  );

const C: Variant = {
  key: "C",
  name: "12 měsíců + poměrový pruh",
  list(ctx, s, open) {
    const y = last12Sums(s, ctx.app.context().now);
    return [
      h(
        "div",
        { class: "card proto-c-hero" },
        h("p", { class: "outstanding__label" }, "Posledních 12 měsíců"),
        h("p", { class: "outstanding__amount" }, formatCost(y.total.cost)),
        h("p", { class: "proto-c-hero__kwh" }, formatKwh(y.total.kwh)),
        splitBar(y),
        h("span", { class: "proto-legends" }, legend("home", y.home, false), legend("public", y.public, false)),
      ),
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-c-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h("span", { class: "month-row__total" }, formatCost(x.total.cost)),
            splitBar(x),
            h("span", { class: "proto-legends" }, legend("home", x.home, false), legend("public", x.public, false)),
            h("span", { class: "month-row__kwh" }, formatKwh(x.total.kwh)),
          );
        }),
      ),
    ];
  },
  detail(_ctx, s, month) {
    const list = sessionsIn(s, month);
    const x = sums(list);
    return {
      header: [],
      body: [
        h(
          "div",
          { class: "card month-summary" },
          h("p", { class: "month-summary__label" }, "Celkem"),
          h("p", { class: "month-summary__total" }, formatCost(x.total.cost)),
          h("p", { class: "month-summary__kwh" }, formatKwh(x.total.kwh)),
          splitBar(x),
          h("span", { class: "proto-legends proto-legends--col" }, legend("home", x.home, true), legend("public", x.public, true)),
        ),
        h(
          "ul",
          { class: "session-list" },
          ...list.map((it) =>
            tappable(
              `session-row session-row--button proto-c-session proto-c-session--${it.kind}`,
              it,
              h(
                "span",
                { class: "proto-b-head" },
                h("span", {}, formatDay(it.date)),
                h("span", { class: "proto-c-session__cost" }, costOrFree(it.cost)),
              ),
              h(
                "span",
                { class: "session-row__detail" },
                it.kind === "home"
                  ? [it.detail, formatKwh(it.kwh), formatPricePerKwh(it.price ?? 0)].filter(Boolean).join(" · ")
                  : [formatKwh(it.kwh), it.cost === 0 ? "" : formatPricePerKwh(it.cost / it.kwh), "veřejně"].filter(Boolean).join(" · "),
              ),
              it.note ? h("span", { class: "session-row__note" }, it.note) : null,
            ),
          ),
        ),
        h("div", { class: "proto-sticky" }, statement(month, "button button--primary proto-full")),
      ],
    };
  },
};

// ─────────────────────────── D: spreadsheet ─────────────────────────

const D: Variant = {
  key: "D",
  name: "Kompaktní tabulka jako CSV",
  list(_ctx, s, open) {
    const head = h(
      "tr",
      {},
      h("th", {}, "Měsíc"),
      h("th", {}, "Doma"),
      h("th", {}, "Veřejně"),
      h("th", {}, "Celkem"),
    );
    const rows = months(s).map((m) => {
      const x = monthSums(s, m);
      const tr = h(
        "tr",
        { class: "proto-d-tap" },
        h("td", {}, title(m)),
        h("td", {}, formatCost(x.home.cost)),
        h("td", {}, formatCost(x.public.cost)),
        h("td", { class: "proto-d-strong" }, formatCost(x.total.cost)),
      );
      tr.addEventListener("click", () => open(m));
      return tr;
    });
    return [
      h("div", { class: "proto-d-scroll" }, h("table", { class: "proto-d" }, h("thead", {}, head), h("tbody", {}, ...rows))),
      h("p", { class: "card__hint" }, "kWh jsou v detailu měsíce."),
    ];
  },
  detail(_ctx, s, month) {
    const list = sessionsIn(s, month);
    const x = sums(list);
    const rows = list.map((it) => {
      const tr = h(
        "tr",
        { class: "proto-d-tap" },
        h("td", {}, formatDay(it.date).replace(/ \d{4}$/, "")),
        h("td", {}, h("span", { class: `proto-dot proto-dot--${it.kind}`, title: KIND[it.kind] }), it.kind === "home" ? "D" : "V"),
        h("td", {}, formatKwh(it.kwh).replace(" kWh", "")),
        h(
          "td",
          {},
          it.cost === 0 ? "zdarma" : formatCost(it.cost).replace(" Kč", ""),
          h("small", { class: "proto-d-sub" }, formatPricePerKwh(it.kind === "home" ? (it.price ?? 0) : it.kwh ? it.cost / it.kwh : 0).replace(" Kč/kWh", "")),
        ),
      );
      tr.addEventListener("click", () => openEditor(it));
      return tr;
    });
    const sub = (label: string, v: Sum, cls: string): HTMLElement =>
      h(
        "tr",
        { class: cls },
        h("td", { colspan: "2" }, label),
        h("td", {}, formatKwh(v.kwh).replace(" kWh", "")),
        h("td", {}, formatCost(v.cost).replace(" Kč", "")),
      );
    return {
      header: [statement(month)],
      body: [
        h(
          "div",
          { class: "proto-d-scroll" },
          h(
            "table",
            { class: "proto-d" },
            h("thead", {}, h("tr", {}, h("th", {}, "Den"), h("th", {}, "Druh"), h("th", {}, "kWh"), h("th", {}, "Kč (Kč/kWh)"))),
            h("tbody", {}, ...rows),
            h(
              "tfoot",
              {},
              sub("Doma", x.home, "proto-d-foot"),
              sub("Veřejně", x.public, "proto-d-foot"),
              sub("Celkem", x.total, "proto-d-foot proto-d-strong"),
            ),
          ),
        ),
        h("p", { class: "card__hint" }, "D = Doma, V = Veřejně. Klepnutím na řádek otevřete editor."),
      ],
    };
  },
};

// ─────────────── Round 2: C with kWh in every month row ───────────────

const hero = (y: Sums, legends: HTMLElement): HTMLElement =>
  h(
    "div",
    { class: "card proto-c-hero" },
    h("p", { class: "outstanding__label" }, "Posledních 12 měsíců"),
    h("p", { class: "outstanding__amount" }, formatCost(y.total.cost)),
    h("p", { class: "proto-c-hero__kwh" }, formatKwh(y.total.kwh)),
    splitBar(y),
    legends,
  );

/** Doma / Veřejně × kWh / Kč as a small aligned grid, dot in front. */
export const miniTable = (x: Sums): HTMLElement =>
  h(
    "span",
    { class: "proto-mini" },
    ...(["home", "public"] as const).flatMap((kind) => [
      h("span", {}, h("span", { class: `proto-dot proto-dot--${kind}` }), KIND[kind]),
      h("span", { class: "proto-mini__kwh" }, formatKwh(x[kind].kwh)),
      h("span", {}, formatCost(x[kind].cost)),
    ]),
  );

const C1: Variant = {
  key: "C1",
  name: "C + kWh v legendě",
  list(ctx, s, open) {
    const y = last12Sums(s, ctx.app.context().now);
    return [
      hero(y, h("span", { class: "proto-legends proto-legends--col" }, legend("home", y.home, true), legend("public", y.public, true))),
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-c-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h("span", { class: "month-row__total" }, formatCost(x.total.cost)),
            h("span", {}),
            h("span", { class: "month-row__kwh proto-end" }, formatKwh(x.total.kwh)),
            splitBar(x),
            h(
              "span",
              { class: "proto-legends proto-legends--start" },
              legend("home", x.home, true),
              legend("public", x.public, true),
            ),
          );
        }),
      ),
    ];
  },
  detail: (ctx, s, month) => C.detail(ctx, s, month),
};

const C2: Variant = {
  key: "C2",
  name: "C + tabulka pod pruhem",
  list(ctx, s, open) {
    const y = last12Sums(s, ctx.app.context().now);
    return [
      hero(y, miniTable(y)),
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-c-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h(
              "span",
              { class: "proto-c2-total" },
              h("span", { class: "month-row__kwh" }, formatKwh(x.total.kwh)),
              h("span", { class: "month-row__total" }, formatCost(x.total.cost)),
            ),
            splitBar(x),
            miniTable(x),
          );
        }),
      ),
    ];
  },
  detail(ctx, s, month) {
    const d = C.detail(ctx, s, month);
    const x = monthSums(s, month);
    // Swap the legend in the summary card for the same mini table as the list.
    d.body[0]?.querySelector(".proto-legends")?.replaceWith(miniTable(x));
    return d;
  },
};

const C2b: Variant = {
  key: "C2b",
  name: "C2 bez karty 12 měsíců",
  list: (ctx, s, open) => C2.list(ctx, s, open).slice(1),
  detail: (ctx, s, month) => C2.detail(ctx, s, month),
};

/** Current month as the big card, the other months as C2 rows. */
const C2c: Variant = {
  key: "C2c",
  name: "C2, aktuální měsíc velký",
  list(ctx, s, open) {
    const m0 = currentMonth(protoNow(ctx.app.context().now));
    const x0 = monthSums(s, m0);
    const heroCard = h(
      "button",
      { class: "card proto-c-hero proto-hero-btn", type: "button" },
      h("p", { class: "outstanding__label" }, `${title(m0)} · tento měsíc`),
      h("p", { class: "outstanding__amount" }, formatCost(x0.total.cost)),
      h("p", { class: "proto-c-hero__kwh" }, formatKwh(x0.total.kwh)),
      splitBar(x0),
      x0.total.kwh === 0 ? h("p", { class: "card__hint" }, "Zatím žádné nabíjení.") : miniTable(x0),
    );
    heroCard.addEventListener("click", () => open(m0));
    const rest = months(s).filter((m) => m !== m0);
    return [
      heroCard,
      h(
        "ul",
        { class: "month-list" },
        ...rest.map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-c-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h(
              "span",
              { class: "proto-c2-total" },
              h("span", { class: "month-row__kwh" }, formatKwh(x.total.kwh)),
              h("span", { class: "month-row__total" }, formatCost(x.total.cost)),
            ),
            splitBar(x),
            miniTable(x),
          );
        }),
      ),
    ];
  },
  detail: (ctx, s, month) => C2.detail(ctx, s, month),
};

let unit: "cost" | "kwh" = "cost";

const C3: Variant = {
  key: "C3",
  name: "C + přepínač Kč / kWh",
  list(ctx, s, open) {
    const y = last12Sums(s, ctx.app.context().now);
    const fmt = (v: Sum): string => (unit === "cost" ? formatCost(v.cost) : formatKwh(v.kwh));
    const other = (v: Sum): string => (unit === "cost" ? formatKwh(v.kwh) : formatCost(v.cost));
    const lg = (kind: Kind, v: Sum): HTMLElement =>
      h("span", { class: "proto-legend" }, h("span", { class: `proto-dot proto-dot--${kind}` }), `${KIND[kind]} ${fmt(v)}`);

    const sw = h("div", { class: "mode-switch proto-unit", role: "radiogroup", "aria-label": "Jednotka" });
    for (const [value, label] of [
      ["cost", "Kč"],
      ["kwh", "kWh"],
    ] as const) {
      const b = h("button", { class: "mode-switch__option", type: "button", role: "radio", "aria-checked": String(unit === value) }, label);
      b.addEventListener("click", () => {
        unit = value;
        ctx.nav.refresh();
      });
      sw.append(b);
    }

    return [
      sw,
      h(
        "div",
        { class: "card proto-c-hero" },
        h("p", { class: "outstanding__label" }, "Posledních 12 měsíců"),
        h("p", { class: "outstanding__amount" }, fmt(y.total)),
        h("p", { class: "proto-c-hero__kwh" }, other(y.total)),
        splitBar(y, unit),
        h("span", { class: "proto-legends" }, lg("home", y.home), lg("public", y.public)),
      ),
      h(
        "ul",
        { class: "month-list" },
        ...months(s).map((m) => {
          const x = monthSums(s, m);
          return monthButton(
            "month-row proto-c-row",
            m,
            open,
            h("span", { class: "month-row__name" }, title(m)),
            h("span", { class: "month-row__total" }, fmt(x.total)),
            splitBar(x, unit),
            h("span", { class: "proto-legends" }, lg("home", x.home), lg("public", x.public)),
            h("span", { class: "month-row__kwh" }, other(x.total)),
          );
        }),
      ),
    ];
  },
  detail: (ctx, s, month) => C.detail(ctx, s, month),
};

/** Round 1 (A, B, D rejected in favour of C); kept for reference. */
export const ROUND1: readonly Variant[] = [A, B, C, D];

export const VARIANTS: readonly Variant[] = [C2c, C2, C2b, C, C1, C3];
