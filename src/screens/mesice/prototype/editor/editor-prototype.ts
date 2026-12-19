// PROTOTYPE (throwaway, never merge): the Session editor with Home / Public
// (map #49, ticket #52). Three variants, `?editor=A|B|C`, opened from the C2c
// month detail of the Měsíce prototype. In-memory only: saving rewrites the
// prototype's Sessions, nothing reaches the real document.
//
// Prefill rules being tested (same in every variant):
// - Home → Public: kWh from the Home calculation, amount empty and required.
// - Public → Home: Odečet (kWh) mode with the Public kWh; price (and in pct
//   cap/loss) from the current Nastavení, with a "převzato z Nastavení" note.
// - Switching back within the same edit restores what was there.
import "./editor.css";
import {
  calculateSession,
  currentMonth,
  formatCost,
  formatDay,
  formatKwh,
  formatMonth,
  formatTyped,
  localDate,
  parseDecimal,
  SESSION_MODES,
} from "../../../../core/index.ts";
import { h } from "../../../../app/dom.ts";
import { field } from "../../../../app/field.ts";
import { pageHeader } from "../../../../app/page-header.ts";
import { prototypeEditor, prototypeSwitcher } from "../../../../app/prototype-switcher.ts";
import type { Page, ScreenContext } from "../../../../app/screen.ts";
import { showToast } from "../../../../app/toast.ts";
import { twoStepButton } from "../../../../app/two-step-button.ts";
import { MODE_FIELDS } from "../../../session-modes.ts";
import { capitalize } from "../../capitalize.ts";
import {
  protoState,
  sums,
  type HomeInputs,
  type HomeMode,
  type Kind,
  type ProtoSession,
  type ProtoState,
  type Sums,
} from "../state.ts";
import { splitBar } from "../variants.ts";

const KIND: Record<Kind, string> = { home: "Doma", public: "Veřejně" };
const title = (month: string): string => capitalize(formatMonth(month));
const costOrFree = (cost: number): string => (cost === 0 ? "zdarma" : formatCost(cost));
const num = (raw: string): string => raw; // typed values stay strings

// ───────────────────────────── draft ──────────────────────────────

type Draft = {
  id: string;
  original: Kind;
  kind: Kind;
  date: string;
  note: string;
  mode: HomeMode;
  p1: string;
  p2: string;
  kwhHome: string;
  start: string;
  end: string;
  price: string;
  cap: string;
  loss: string;
  kwhPublic: string;
  amount: string;
  /** Price / cap / loss were filled from Nastavení in this edit. */
  fromSettings: { price: boolean; rates: boolean };
  /** kWh for Public was filled from the Home calculation. */
  kwhFromHome: boolean;
};

const typed = (value: number | null | undefined): string => (value === null || value === undefined ? "" : formatTyped(value));

function draftOf(x: ProtoSession): Draft {
  const hi = x.home;
  return {
    id: x.id,
    original: x.kind,
    kind: x.kind,
    date: x.date,
    note: x.note,
    mode: hi?.mode ?? "kwh",
    p1: typed(hi?.p1),
    p2: typed(hi?.p2),
    kwhHome: hi?.mode === "kwh" ? typed(x.kwh) : "",
    start: typed(hi?.start),
    end: typed(hi?.end),
    price: x.kind === "home" ? typed(x.price) : "",
    cap: typed(hi?.cap),
    loss: typed(hi?.loss),
    kwhPublic: x.kind === "public" ? typed(x.kwh) : "",
    amount: x.kind === "public" ? typed(x.cost) : "",
    fromSettings: { price: false, rates: false },
    kwhFromHome: false,
  };
}

function switchKind(s: ProtoState, d: Draft, kind: Kind): void {
  if (kind === d.kind) return;
  if (kind === "public") {
    const calc = calcHome(d);
    if (calc.ok && (d.kwhPublic.trim() === "" || d.kwhFromHome)) {
      d.kwhPublic = formatTyped(calc.kwh);
      d.kwhFromHome = true;
    }
  } else {
    if (d.price.trim() === "") {
      d.price = formatTyped(s.settings.price);
      d.fromSettings.price = true;
    }
    if (d.original === "public" && d.kwhHome.trim() === "" && d.p1 === "" && d.start === "") {
      d.mode = "kwh";
      d.kwhHome = d.kwhPublic;
    }
    fillRates(s, d);
  }
  d.kind = kind;
}

function switchMode(s: ProtoState, d: Draft, mode: HomeMode): void {
  d.mode = mode;
  fillRates(s, d);
}

/** pct without cap/loss in the draft: take them from Nastavení. */
function fillRates(s: ProtoState, d: Draft): void {
  if (d.mode !== "pct" || d.cap.trim() !== "" || d.loss.trim() !== "") return;
  d.cap = formatTyped(s.settings.cap);
  d.loss = formatTyped(s.settings.loss);
  d.fromSettings.rates = true;
}

function ratesNote(s: ProtoState, d: Draft): string {
  const { price, rates } = d.fromSettings;
  const pct = d.mode === "pct";
  if (price && rates && pct) return "Cena, kapacita a ztráty převzaty z Nastavení";
  if (price) return "Cena převzata z Nastavení";
  if (rates && pct) return `Kapacita a ztráty převzaty z Nastavení (${s.settings.carName})`;
  return "";
}

// ───────────────────────────── calc ──────────────────────────────

type Calc =
  | { ok: true; kwh: number; cost: number; price: number | null; detail: string; home: HomeInputs | null }
  | { ok: false; error: string };

function calcHome(d: Draft): Calc {
  const price = parseDecimal(d.price);
  if (d.price.trim() === "" || price === null || price <= 0) return { ok: false, error: "Zadejte cenu za kWh, např. 4,03." };
  const cap = parseDecimal(d.cap) ?? 0;
  const loss = parseDecimal(d.loss) ?? 0;
  if (d.mode === "pct" && (cap < 1 || cap > 200)) return { ok: false, error: "Kapacita musí být 1–200 kWh." };
  if (d.mode === "pct" && (loss < 0 || loss > 50)) return { ok: false, error: "Ztráty musí být 0–50 %." };
  const inputs =
    d.mode === "pct"
      ? { mode: "pct" as const, p1: d.p1, p2: d.p2 }
      : d.mode === "meter"
        ? { mode: "meter" as const, start: d.start, end: d.end }
        : { mode: "kwh" as const, kwh: d.kwhHome };
  const r = calculateSession(inputs, { price, cap, loss });
  if (!r.ok) return { ok: false, error: r.error };
  const f = r.fields;
  const home: HomeInputs = {
    mode: f.mode,
    p1: f.mode === "pct" ? f.p1 : null,
    p2: f.mode === "pct" ? f.p2 : null,
    start: f.mode === "meter" ? f.start : null,
    end: f.mode === "meter" ? f.end : null,
    cap: f.mode === "pct" ? f.cap : null,
    loss: f.mode === "pct" ? f.loss : null,
  };
  const detail =
    f.mode === "pct" ? `${formatTyped(f.p1)} → ${formatTyped(f.p2)} %` : f.mode === "meter" ? `${formatTyped(f.start)} → ${formatTyped(f.end)}` : "";
  return { ok: true, kwh: r.kwh, cost: r.cost, price, detail, home };
}

function calcPublic(d: Draft): Calc {
  if (d.kwhPublic.trim() === "") return { ok: false, error: "Zadejte množství v kWh z dokladu." };
  const kwh = parseDecimal(d.kwhPublic);
  if (kwh === null || kwh <= 0) return { ok: false, error: "Množství musí být číslo větší než 0 kWh." };
  if (d.amount.trim() === "") return { ok: false, error: "Zadejte částku z dokladu (0 = zdarma)." };
  const amount = parseDecimal(d.amount);
  if (amount === null || amount < 0) return { ok: false, error: "Částka musí být číslo, 0 nebo víc." };
  return { ok: true, kwh: Math.round(kwh * 100) / 100, cost: amount, price: null, detail: "", home: null };
}

function calc(ctx: ScreenContext, d: Draft): Calc {
  if (d.date === "") return { ok: false, error: "Zadejte datum." };
  if (d.date > localDate(ctx.app.context().now)) return { ok: false, error: "Datum nemůže být v budoucnosti." };
  return d.kind === "home" ? calcHome(d) : calcPublic(d);
}

// ───────────────────────────── impact ──────────────────────────────

type MonthChange = { month: string; before: Sums; after: Sums };
type Impact = {
  before: ProtoSession;
  after: ProtoSession | null;
  months: MonthChange[];
};

function updated(before: ProtoSession, d: Draft, c: Calc & { ok: true }): ProtoSession {
  return {
    ...before,
    kind: d.kind,
    date: d.date,
    note: d.note,
    kwh: c.kwh,
    cost: c.cost,
    price: c.price,
    detail: c.detail,
    home: c.home,
  };
}

function impact(s: ProtoState, before: ProtoSession, d: Draft, c: Calc): Impact {
  const after = c.ok ? updated(before, d, c) : null;
  const others = s.sessions.filter((x) => x.id !== before.id);
  const touched = [...new Set([before.date.slice(0, 7), ...(after ? [after.date.slice(0, 7)] : [])])];
  return {
    before,
    after,
    months: touched.map((month) => ({
      month,
      before: sums(s.sessions.filter((x) => x.date.startsWith(month))),
      after: sums([...others, ...(after ? [after] : [before])].filter((x) => x.date.startsWith(month))),
    })),
  };
}

const change = (a: number, b: number): string => (Math.abs(a - b) < 0.005 ? formatCost(b) : `${fmt2(a)} → ${formatCost(b)}`);
const fmt2 = (v: number): string => formatCost(v).replace(/\s*Kč$/, "");
const delta = (a: number, b: number): string => {
  const d = b - a;
  if (Math.abs(d) < 0.005) return "beze změny";
  return `${d > 0 ? "+" : "−"}${formatCost(Math.abs(d))}`;
};
const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;

// ───────────────────────────── form pieces ──────────────────────────────

type Ctx = { ctx: ScreenContext; s: ProtoState; d: Draft; update: () => void; rerender: () => void };

function segmented<T extends string>(
  label: string,
  options: readonly { value: T; label: string }[],
  current: T,
  onPick: (value: T) => void,
  extraClass = "",
): HTMLElement {
  const group = h("div", {
    class: `mode-switch ${extraClass}`,
    role: "radiogroup",
    "aria-label": label,
    style: `grid-template-columns:repeat(${options.length},1fr)`,
  });
  for (const option of options) {
    const b = h(
      "button",
      { class: "mode-switch__option", type: "button", role: "radio", "aria-checked": String(option.value === current) },
      option.label,
    );
    b.addEventListener("click", () => onPick(option.value));
    group.append(b);
  }
  return group;
}

type TextKey = "p1" | "p2" | "kwhHome" | "start" | "end" | "price" | "cap" | "loss" | "kwhPublic" | "amount" | "note";

function text(c: Ctx, key: TextKey, label: string, placeholder: string, extra: (Node | null)[] = [], decimal = true): HTMLElement {
  const id = `proto-ed-${key}`;
  const input = h("input", {
    class: "field__input",
    id,
    type: "text",
    inputmode: decimal ? "decimal" : undefined,
    autocomplete: "off",
    placeholder,
    value: num(c.d[key]),
  });
  input.addEventListener("input", () => {
    c.d[key] = input.value;
    if (key === "kwhPublic") c.d.kwhFromHome = false;
    c.update();
  });
  return field(id, label, input, ...extra);
}

function dateField(c: Ctx): HTMLElement {
  const input = h("input", {
    class: "field__input",
    id: "proto-ed-date",
    type: "date",
    value: c.d.date,
    max: localDate(c.ctx.app.context().now),
  });
  input.addEventListener("input", () => {
    c.d.date = input.value;
    c.update();
  });
  return field("proto-ed-date", "Datum", input);
}

const KIND_OPTIONS = [
  { value: "home", label: "Doma" },
  { value: "public", label: "Veřejně" },
] as const;

function kindSegmented(c: Ctx): HTMLElement {
  return segmented("Druh nabíjení", KIND_OPTIONS, c.d.kind, (kind) => {
    switchKind(c.s, c.d, kind);
    c.rerender();
  }, "proto-ed-kind");
}

function kindSelect(c: Ctx): HTMLElement {
  const select = h(
    "select",
    { class: "field__input", id: "proto-ed-kind" },
    ...KIND_OPTIONS.map((o) => h("option", { value: o.value, selected: o.value === c.d.kind }, o.label)),
  );
  select.addEventListener("change", () => {
    switchKind(c.s, c.d, select.value as Kind);
    c.rerender();
  });
  return field("proto-ed-kind", "Druh", select);
}

/** The kind's own fields: Home mode switch + inputs, or Public kWh + amount. */
function kindFields(c: Ctx): HTMLElement[] {
  if (c.d.kind === "public") {
    const hint = c.d.kwhFromHome ? h("p", { class: "card__hint proto-ed-from" }, "Převzato z výpočtu Doma, zkontrolujte podle dokladu.") : null;
    return [
      h(
        "div",
        { class: "session-editor__fields" },
        text(c, "kwhPublic", "Nabito (kWh)", "např. 38,4", [hint]),
        text(c, "amount", "Zaplaceno (Kč)", "0 = zdarma"),
      ),
    ];
  }
  return [
    segmented("Způsob zápisu", SESSION_MODES.map(({ mode, label }) => ({ value: mode, label })), c.d.mode, (mode) => {
      switchMode(c.s, c.d, mode);
      c.rerender();
    }),
    h(
      "div",
      { class: "session-editor__fields" },
      ...MODE_FIELDS[c.d.mode].map(({ field: f, label, placeholder }) =>
        text(c, f === "kwh" ? "kwhHome" : f, label, placeholder),
      ),
    ),
  ];
}

/** "Platilo při zápisu": Home only. */
function ratesCard(c: Ctx): HTMLElement | null {
  if (c.d.kind !== "home") return null;
  const pct = c.d.mode === "pct";
  const note = ratesNote(c.s, c.d);
  return h(
    "div",
    { class: "card" },
    h("h2", { class: "card__title" }, "Platilo při zápisu"),
    h(
      "div",
      { class: "session-editor__fields" },
      text(c, "price", "Cena (Kč/kWh)", "např. 4,03"),
      pct ? text(c, "cap", "Kapacita baterie (kWh)", "např. 77") : null,
      pct ? text(c, "loss", "Ztráty při nabíjení (%)", "např. 12") : null,
    ),
    note ? h("p", { class: "card__hint proto-ed-from" }, note) : null,
  );
}

// ───────────────────────────── variants ──────────────────────────────

type Variant = {
  key: string;
  name: string;
  /** The form above the error line and delete button. */
  form(c: Ctx): (HTMLElement | null)[];
  panel(i: Impact): HTMLElement[];
  toast(i: Impact): string;
};

const sessionLine = (i: Impact): string => {
  const a = i.after;
  if (!a) return `Nabíjení: ${KIND[i.before.kind]} ${formatCost(i.before.cost)} (${formatKwh(i.before.kwh)})`;
  if (a.kind !== i.before.kind)
    return `Nabíjení: ${KIND[i.before.kind]} ${formatCost(i.before.cost)} → ${KIND[a.kind]} ${costOrFree(a.cost)} (${formatKwh(a.kwh)})`;
  return `Nabíjení: ${change(i.before.cost, a.cost)} (${formatKwh(a.kwh)})`;
};

/** A: like Zápis (switch on top); panel as text lines, changed parts only + Celkem. */
const A: Variant = {
  key: "A",
  name: "Přepínač nahoře, řádky",
  form: (c) => [
    h(
      "div",
      { class: "card" },
      kindSegmented(c),
      dateField(c),
      ...kindFields(c),
      text(c, "note", "Poznámka", "", [], false),
    ),
    ratesCard(c),
  ],
  panel(i) {
    return [
      h("p", { class: "session-editor__line session-editor__line--session" }, sessionLine(i)),
      ...i.months.map((m) => {
        const parts = (["home", "public"] as const)
          .filter((k) => !same(m.before[k].cost, m.after[k].cost) || !same(m.before[k].kwh, m.after[k].kwh))
          .map((k) => `${KIND[k]} ${change(m.before[k].cost, m.after[k].cost)}`);
        parts.push(`Celkem ${change(m.before.total.cost, m.after.total.cost)}`);
        return h("p", { class: "session-editor__line" }, h("strong", {}, title(m.month)), ` ${parts.join(" · ")}`);
      }),
    ];
  },
  toast(i) {
    const parts = i.months.map((m) => `${title(m.month)}: Celkem ${change(m.before.total.cost, m.after.total.cost)}`);
    return `Uloženo · ${parts.join(", ")}`;
  },
};

/** B: kind as a "Druh" field next to the date; panel as Před / Po table per month. */
const B: Variant = {
  key: "B",
  name: "Druh jako pole, tabulka Před / Po",
  form: (c) => [
    h(
      "div",
      { class: "card" },
      h("div", { class: "session-editor__row" }, dateField(c), kindSelect(c)),
      ...kindFields(c),
      text(c, "note", "Poznámka", "", [], false),
    ),
    ratesCard(c),
  ],
  panel(i) {
    const table = (m: MonthChange): HTMLElement => {
      const row = (label: string, k: "home" | "public" | "total", dot: Kind | null): HTMLElement[] => {
        const changed = !same(m.before[k].cost, m.after[k].cost);
        const cls = `proto-ed-cell${changed ? " proto-ed-cell--changed" : ""}${k === "total" ? " proto-ed-cell--total" : ""}`;
        return [
          h("span", { class: cls }, dot ? h("span", { class: `proto-dot proto-dot--${dot}` }) : null, label),
          h("span", { class: `${cls} proto-ed-num` }, formatCost(m.before[k].cost)),
          h("span", { class: `${cls} proto-ed-num` }, formatCost(m.after[k].cost)),
        ];
      };
      return h(
        "div",
        { class: "proto-ed-table" },
        h("span", { class: "proto-ed-head" }, title(m.month)),
        h("span", { class: "proto-ed-head proto-ed-num" }, "Před"),
        h("span", { class: "proto-ed-head proto-ed-num" }, "Po"),
        ...row("Doma", "home", "home"),
        ...row("Veřejně", "public", "public"),
        ...row("Celkem", "total", null),
      );
    };
    return [
      h("p", { class: "session-editor__line session-editor__line--session" }, sessionLine(i)),
      h("div", { class: `proto-ed-tables${i.months.length > 1 ? " proto-ed-tables--two" : ""}` }, ...i.months.map(table)),
    ];
  },
  toast(i) {
    const a = i.after!;
    const kind = a.kind !== i.before.kind ? ` · ${KIND[i.before.kind]} → ${KIND[a.kind]}` : "";
    const moved = i.months.length > 1 ? ` · přesunuto do ${formatMonth(a.date.slice(0, 7))}` : "";
    const m = i.months.find((x) => x.month === a.date.slice(0, 7))!;
    return `Uloženo${kind}${moved} · Celkem ${change(m.before.total.cost, m.after.total.cost)}`;
  },
};

/** C: kind as a coloured header with a "Změnit na …" action; panel as deltas + split bar before → after. */
const C: Variant = {
  key: "C",
  name: "Změna druhu jako akce, rozdíly + pruh",
  form(c) {
    const other: Kind = c.d.kind === "home" ? "public" : "home";
    const convert = h(
      "button",
      { class: "button proto-ed-convert", type: "button" },
      other === "public" ? "Změnit na veřejné nabíjení" : "Změnit na domácí nabíjení",
    );
    convert.addEventListener("click", () => {
      switchKind(c.s, c.d, other);
      c.rerender();
    });
    let banner: HTMLElement | null = null;
    if (c.d.kind !== c.d.original) {
      const undo = h("button", { class: "button", type: "button" }, "Vrátit");
      undo.addEventListener("click", () => {
        switchKind(c.s, c.d, c.d.original);
        c.rerender();
      });
      const how =
        c.d.kind === "public"
          ? "kWh převzato z výpočtu, doplňte částku z dokladu."
          : `Cena ${c.d.fromSettings.price ? "převzata z Nastavení" : "ponechána"}; zkontrolujte způsob zápisu.`;
      banner = h(
        "div",
        { class: `card proto-ed-banner proto-ed-banner--${c.d.kind}` },
        h("p", {}, h("strong", {}, `Změněno z ${KIND[c.d.original]} na ${KIND[c.d.kind]}.`), ` ${how}`),
        undo,
      );
    }
    return [
      banner,
      h(
        "div",
        { class: `card proto-ed-kindcard proto-ed-kindcard--${c.d.kind}` },
        h("p", { class: "proto-ed-kindtitle" }, c.d.kind === "home" ? "Domácí nabíjení" : "Veřejné nabíjení"),
        dateField(c),
        ...kindFields(c),
        text(c, "note", "Poznámka", "", [], false),
      ),
      ratesCard(c),
      convert,
    ];
  },
  panel(i) {
    const a = i.after;
    const big = a ? delta(i.before.cost, a.cost) : "—";
    return [
      h(
        "p",
        { class: "proto-ed-delta" },
        h("span", {}, "Nabíjení"),
        h("strong", {}, big),
        a ? h("span", { class: "proto-ed-delta__sub" }, `${costOrFree(a.cost)} · ${formatKwh(a.kwh)}`) : null,
      ),
      ...i.months.map((m) =>
        h(
          "div",
          { class: "proto-ed-month" },
          h(
            "p",
            { class: "session-editor__line" },
            h("strong", {}, title(m.month)),
            ` Celkem ${change(m.before.total.cost, m.after.total.cost)} (${delta(m.before.total.cost, m.after.total.cost)})`,
          ),
          h("span", { class: "proto-ed-bars" }, h("span", { class: "proto-ed-bar--before" }, splitBar(m.before)), splitBar(m.after)),
        ),
      ),
    ];
  },
  toast(i) {
    const parts = i.months.map((m) => `${title(m.month)} ${delta(m.before.total.cost, m.after.total.cost)}`);
    return `Uloženo · ${parts.join(", ")}`;
  },
};

const VARIANTS: readonly Variant[] = [A, B, C];
const pick = (key: string | null): Variant => VARIANTS.find((v) => v.key === key) ?? VARIANTS[0]!;

// ───────────────────────────── page ──────────────────────────────

export function editorPage(sessionId: string): Page {
  let draft: Draft | null = null;
  return {
    render(ctx) {
      const s = protoState(ctx.app.doc, ctx.app.context().now);
      const before = s.sessions.find((x) => x.id === sessionId);
      if (!before) return h("section", { class: "session-editor" }, pageHeader(ctx, "Nabíjení"), h("p", { class: "screen" }, "Nabíjení už neexistuje."));
      draft ??= draftOf(before);
      return editor(ctx, s, before, draft);
    },
  };
}

function editor(ctx: ScreenContext, s: ProtoState, before: ProtoSession, d: Draft): HTMLElement {
  const variant = pick(prototypeEditor());
  const save = h("button", { class: "button button--primary", type: "button" }, "Uložit");
  const error = h("p", { class: "field__error session-editor__error", "aria-live": "polite" });
  const panel = h("div", { class: `session-editor__panel proto-ed-panel proto-ed-panel--${variant.key}`, "aria-live": "polite" });
  const debug = h("pre", { class: "proto-ed-debug" });

  const update = (): void => {
    const c = calc(ctx, d);
    const i = impact(s, before, d, c);
    save.disabled = !c.ok;
    error.textContent = c.ok ? "" : c.error;
    panel.replaceChildren(...variant.panel(i));
    debug.textContent = JSON.stringify({ draft: d, calc: c }, null, 1);
  };
  const c: Ctx = { ctx, s, d, update, rerender: () => ctx.nav.refresh() };

  save.addEventListener("click", () => {
    const r = calc(ctx, d);
    if (!r.ok) return;
    const i = impact(s, before, d, r);
    const after = updated(before, d, r);
    s.sessions = s.sessions.map((x) => (x.id === before.id ? after : x));
    ctx.nav.back();
    showToast(variant.toast(i));
  });

  const remove = twoStepButton({
    label: "Smazat nabíjení",
    className: "session-editor__delete",
    onConfirm: () => {
      s.sessions = s.sessions.filter((x) => x.id !== before.id);
      ctx.nav.back();
      showToast("Nabíjení smazáno");
    },
  });

  const page = h(
    "section",
    { class: "session-editor" },
    pageHeader(ctx, `Nabíjení ${formatDay(before.date)}`, save),
    h(
      "div",
      { class: "screen" },
      ...variant.form(c),
      error,
      remove,
      h(
        "details",
        { class: "proto-panel" },
        h("summary", {}, "PROTOTYP: stav (není součást návrhu)"),
        h(
          "p",
          { style: "margin:8px 0 4px" },
          `Nastavení: ${formatCost(s.settings.price)}/kWh, ${s.settings.carName} ${formatTyped(s.settings.cap)} kWh, ztráty ${formatTyped(s.settings.loss)} %. ` +
            "Vzorová Doma nabíjení mají snímek 3,95 Kč/kWh a 75 kWh, aby bylo vidět, co se bere z Nastavení.",
        ),
        debug,
      ),
    ),
    panel,
    prototypeSwitcher(VARIANTS, variant.key, () => ctx.nav.refresh(), "editor"),
  );
  update();
  return page;
}

/** For `npm run prototype:editor`: a Home Session of the current month to open first. */
export function firstSession(ctx: ScreenContext | { app: ScreenContext["app"] }): string | null {
  const s = protoState(ctx.app.doc, ctx.app.context().now);
  const m0 = currentMonth(ctx.app.context().now);
  const inMonth = s.sessions.filter((x) => x.date.startsWith(m0)).sort((a, b) => a.date.localeCompare(b.date));
  return (inMonth.find((x) => x.kind === "home") ?? inMonth[0])?.id ?? null;
}
