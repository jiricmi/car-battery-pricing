// PROTOTYPE (throwaway, never merge), ticket #74: how Place, Operator and
// Rated power look on a Public Session in Zápis and in the month detail row.
// Three structurally different variants, switched by `?variant=A|B|C`.
// Everything lives in memory: "Zapsat" adds to the fake history below, the
// real document is never touched.
import "./public-extras.css";
import { h } from "../../../app/dom.ts";
import { prototypeSwitcher, prototypeVariant, type PrototypeVariant } from "../../../app/prototype-switcher.ts";

export const VARIANTS: readonly PrototypeVariant[] = [
  { key: "A", name: "Nativní výběr" },
  { key: "B", name: "Čipy" },
  { key: "C", name: "Místo napřed" },
];

// ---------------------------------------------------------------- data

const CZECH = ["ČEZ", "PRE", "E.ON", "innogy", "Tesla", "Teplárny Brno", "Lidl", "Shell", "Ionity", "MOL", "ORLEN", "Chargee"];
const ABROAD: readonly { name: string; countries: string }[] = [
  { name: "GreenWay", countries: "SK, PL" },
  { name: "OMV", countries: "AT" },
  { name: "EnBW", countries: "DE" },
];
const POWER_PICKS = ["22", "50", "75", "150", "350"];

type FakeSession = { date: string; place: string; operator: string; power: string; kwh: string; amount: string };

/** Fake earlier Public Sessions: what suggestions and usage counts come from. */
const history: FakeSession[] = [
  { date: "2026-12-17", place: "Praha, OC Chodov", operator: "PRE", power: "50", kwh: "24,10", amount: "217,00" },
  { date: "2026-12-12", place: "Humpolec, Shell u D1", operator: "Shell", power: "150", kwh: "41,30", amount: "433,65" },
  { date: "2026-12-05", place: "Jihlava, Kaufland", operator: "E.ON", power: "150", kwh: "35,00", amount: "322,00" },
  { date: "2026-11-28", place: "Humpolec, Shell u D1", operator: "Shell", power: "150", kwh: "38,40", amount: "403,20" },
  { date: "2026-11-20", place: "Brno, Lidl Vídeňská", operator: "Lidl", power: "50", kwh: "20,00", amount: "0" },
  { date: "2026-11-02", place: "Praha, Malešice", operator: "ČEZ", power: "75", kwh: "30,00", amount: "270,00" },
  { date: "2026-10-30", place: "Praha, Malešice", operator: "ČEZ", power: "75", kwh: "28,00", amount: "252,00" },
  { date: "2026-10-25", place: "Praha, Malešice", operator: "ČEZ", power: "75", kwh: "31,50", amount: "283,50" },
  { date: "2026-08-14", place: "München, Allianz Arena", operator: "EnBW", power: "300", kwh: "45,00", amount: "585,00" },
  { date: "2026-08-10", place: "Pension U Lípy", operator: "Hotel U Lípy", power: "11", kwh: "40,00", amount: "0" },
];

type Extras = { place: string; operator: string; custom: boolean; power: string };
const extras: Extras = { place: "", operator: "", custom: false, power: "" };

function clearExtras(): void {
  Object.assign(extras, { place: "", operator: "", custom: false, power: "" });
}

/** Picking a known Place fills Operator and Rated power from its latest Session, never over what is filled in. */
function pickPlace(place: string): void {
  extras.place = place;
  const latest = history.find((session) => session.place === place);
  if (!latest) return;
  if (!extras.operator) {
    extras.operator = latest.operator;
    extras.custom = false;
  }
  if (!extras.power) extras.power = latest.power;
}

const isBuiltIn = (name: string): boolean => CZECH.includes(name) || ABROAD.some((a) => a.name === name);
const uses = (name: string): number => history.filter((s) => s.operator === name).length;
const lastUse = (name: string): string => history.find((s) => s.operator === name)?.date ?? "";

/** Used first (by count, ties by most recent), then the rest in the fixed order. */
function byUse(names: readonly string[]): string[] {
  const used = names.filter((n) => uses(n) > 0).sort((a, b) => uses(b) - uses(a) || lastUse(b).localeCompare(lastUse(a)));
  return [...used, ...names.filter((n) => uses(n) === 0)];
}

type Group = { title: string; items: { name: string; label: string }[] };

/** Česko, Zahraničí, Vlastní (only when non-empty); never mixed. */
function operatorGroups(): Group[] {
  const custom = [...new Set(history.map((s) => s.operator).filter((n) => !isBuiltIn(n)))];
  const groups: Group[] = [
    { title: "Česko", items: byUse(CZECH).map((name) => ({ name, label: name })) },
    {
      title: "Zahraničí",
      items: byUse(ABROAD.map((a) => a.name)).map((name) => ({ name, label: `${name} (${ABROAD.find((a) => a.name === name)?.countries})` })),
    },
  ];
  if (custom.length) groups.push({ title: "Vlastní", items: byUse(custom).map((name) => ({ name, label: name })) });
  return groups;
}

/** Distinct Places, most used first, ties by most recent. */
function placeSuggestions(filter = ""): { place: string; operator: string; power: string }[] {
  const places = [...new Set(history.map((s) => s.place))];
  const count = (p: string): number => history.filter((s) => s.place === p).length;
  return places
    .filter((p) => p.toLocaleLowerCase("cs").includes(filter.toLocaleLowerCase("cs")))
    .sort((a, b) => count(b) - count(a))
    .map((place) => {
      const latest = history.find((s) => s.place === place)!;
      return { place, operator: latest.operator, power: latest.power };
    });
}

// ---------------------------------------------------------------- entry points

export function prototypeActive(): boolean {
  return prototypeVariant() !== null;
}

let rerenderAll: (() => void) | null = null;

/** The extra inputs under the Public kWh / amount fields, for the current variant. */
export function publicExtras(): HTMLElement {
  const host = h("div", { class: "proto-extras" });
  const render = (): void => {
    const variant = prototypeVariant() ?? "A";
    const rerender = (): void => {
      render();
      rerenderAll?.();
    };
    host.replaceChildren(variant === "B" ? variantB(rerender) : variant === "C" ? variantC(rerender) : variantA(rerender));
  };
  render();
  return host;
}

/** Instead of logging: append to the fake history, clear the extras. */
export function prototypeLog(kwh: string, amount: string, date: string): void {
  history.unshift({
    date,
    place: extras.place.trim(),
    operator: extras.operator.trim(),
    power: extras.power.trim(),
    kwh: kwh || "0",
    amount: amount || "0",
  });
  clearExtras();
}

/** Below the form: the month detail rows in the variant's style, the state panel and the switcher. */
export function prototypeBelow(onSwitch: () => void): HTMLElement {
  const host = h("div");
  const render = (): void => {
    const variant = prototypeVariant() ?? "A";
    const rows = history.slice(0, 6).map((s) => monthRow(variant, s));
    host.replaceChildren(
      h("h2", { class: "proto-heading" }, "Náhled: řádky v detailu měsíce"),
      h("ul", { class: "session-list" }, ...rows),
      statePanel(),
      prototypeSwitcher(VARIANTS, variant, () => {
        onSwitch();
      }),
    );
  };
  rerenderAll = render;
  render();
  return host;
}

function statePanel(): HTMLElement {
  const groups = operatorGroups()
    .map((g) => `${g.title}: ${g.items.map((i) => `${i.name}${uses(i.name) ? `×${uses(i.name)}` : ""}`).join(", ")}`)
    .join("\n");
  return h(
    "pre",
    { class: "proto-state" },
    `PROTOTYP (nic se neukládá)\nMísto: ${JSON.stringify(extras.place)}\nProvozovatel: ${JSON.stringify(extras.operator)}${extras.custom ? " (Jiný)" : ""}\nVýkon: ${JSON.stringify(extras.power)}\n\nPořadí v nabídce:\n${groups}`,
  );
}

// ---------------------------------------------------------------- shared bits

function textInput(id: string, value: string, placeholder: string, onInput: (v: string) => void, extra: Record<string, string> = {}): HTMLInputElement {
  const input = h("input", { class: "field__input", id, type: "text", autocomplete: "off", placeholder, value, ...extra });
  input.addEventListener("input", () => onInput(input.value));
  return input;
}

function fieldBox(id: string, label: string, ...content: (Node | null)[]): HTMLElement {
  return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), ...content);
}

function powerInput(id: string, onChange: () => void = () => {}): HTMLElement {
  return h(
    "div",
    { class: "proto-kw" },
    textInput(id, extras.power, "např. 150", (v) => {
      extras.power = v;
      onChange();
    }, { inputmode: "numeric" }),
    h("span", { class: "proto-kw__unit" }, "kW"),
  );
}

function operatorLabel(name: string): string {
  const abroad = ABROAD.find((a) => a.name === name);
  return abroad ? `${name} (${abroad.countries})` : name;
}

function money(amount: string): string {
  return amount === "0" ? "zdarma" : `${amount} Kč`;
}

function day(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(d)}. ${Number(m)}.`;
}

// ---------------------------------------------------------------- variant A: native select + datalist

function variantA(rerender: () => void): HTMLElement {
  const list = h("datalist", { id: "proto-places" }, ...placeSuggestions().map((p) => h("option", { value: p.place })));
  const place = textInput("proto-place", extras.place, "např. Humpolec, Shell u D1", (v) => {
    extras.place = v;
    if (placeSuggestions().some((p) => p.place === v)) {
      pickPlace(v);
      rerender();
    }
  }, { list: "proto-places" });

  const select = h("select", { class: "field__input", id: "proto-operator" }, h("option", { value: "" }, "— nevyplněno —"));
  for (const group of operatorGroups()) {
    select.append(h("optgroup", { label: group.title }, ...group.items.map((i) => h("option", { value: i.name, selected: !extras.custom && extras.operator === i.name }, i.label))));
  }
  select.append(h("option", { value: "__other", selected: extras.custom }, "Jiný…"));
  select.addEventListener("change", () => {
    extras.custom = select.value === "__other";
    extras.operator = extras.custom ? "" : select.value;
    rerender();
  });
  const other = extras.custom
    ? textInput("proto-operator-other", extras.operator, "název provozovatele", (v) => (extras.operator = v))
    : null;

  return h(
    "div",
    { class: "proto-a" },
    fieldBox("proto-place", "Místo (nepovinné)", place, list),
    h(
      "div",
      { class: "zapis__mode-fields" },
      fieldBox("proto-operator", "Provozovatel", select, other),
      fieldBox("proto-power", "Výkon stanice", powerInput("proto-power")),
    ),
  );
}

// ---------------------------------------------------------------- variant B: chips everywhere

let showAllCzech = false;

function variantB(rerender: () => void): HTMLElement {
  const chip = (label: string, active: boolean, onClick: () => void, cls = ""): HTMLElement => {
    const b = h("button", { type: "button", class: `proto-chip ${cls}`, "aria-pressed": String(active) }, label);
    b.addEventListener("click", onClick);
    return b;
  };

  // Place: input + the top 3 Places as chips under it.
  const place = textInput("proto-place", extras.place, "např. Humpolec, Shell u D1", (v) => (extras.place = v));
  const placeChips = h(
    "div",
    { class: "proto-chips" },
    ...placeSuggestions()
      .slice(0, 3)
      .map((p) => chip(p.place, extras.place === p.place, () => {
        pickPlace(p.place);
        rerender();
      }, "proto-chip--place")),
  );

  // Operator: collapsed = Česko top 6; "Další…" reveals the rest of Česko, Vlastní, Zahraničí and Jiný….
  const select = (name: string): void => {
    extras.operator = extras.operator === name && !extras.custom ? "" : name;
    extras.custom = false;
    rerender();
  };
  const all = operatorGroups();
  const hiddenCount = (all.find((g) => g.title === "Česko")?.items.length ?? 0) - 6 + (all.find((g) => g.title === "Zahraničí")?.items.length ?? 0) + (all.find((g) => g.title === "Vlastní")?.items.length ?? 0) + 1;
  // A selected hidden Operator keeps the list expanded so the selection stays visible.
  const expanded = showAllCzech || extras.custom || (extras.operator !== "" && !all.some((g) => (g.title === "Česko" ? g.items.slice(0, 6) : []).some((i) => i.name === extras.operator)));
  const order = expanded ? ["Česko", "Vlastní", "Zahraničí"] : ["Česko"];
  const groups = order.flatMap((title) => all.filter((g) => g.title === title)).map((group) => {
    const items = group.title === "Česko" && !expanded ? group.items.slice(0, 6) : group.items;
    return h(
      "div",
      { class: "proto-group" },
      h("p", { class: "proto-group__title" }, group.title),
      h("div", { class: "proto-chips" }, ...items.map((i) => chip(i.label, !extras.custom && extras.operator === i.name, () => select(i.name)))),
    );
  });
  const more = expanded
    ? null
    : h("div", { class: "proto-chips" }, chip(`Další… (${hiddenCount})`, false, () => {
        showAllCzech = true;
        rerender();
      }, "proto-chip--more"));
  const other = !expanded ? more : h(
    "div",
    { class: "proto-group" },
    h(
      "div",
      { class: "proto-chips" },
      chip("＋ Jiný…", extras.custom, () => {
        extras.custom = !extras.custom;
        extras.operator = "";
        rerender();
      }),
    ),
    extras.custom ? textInput("proto-operator-other", extras.operator, "název provozovatele", (v) => (extras.operator = v)) : null,
  );

  // Rated power: quick picks + "jiný".
  const pickCustomPower = extras.power !== "" && !POWER_PICKS.includes(extras.power);
  const powerChips = h(
    "div",
    { class: "proto-chips" },
    ...POWER_PICKS.map((p) => chip(`${p} kW`, extras.power === p, () => {
      extras.power = extras.power === p ? "" : p;
      rerender();
    })),
    chip("jiný", pickCustomPower, () => {
      extras.power = pickCustomPower ? "" : " ";
      rerender();
    }),
  );
  const powerOther = pickCustomPower ? powerInput("proto-power") : null;

  return h(
    "div",
    { class: "proto-b" },
    fieldBox("proto-place", "Místo (nepovinné)", place, placeChips),
    h("p", { class: "field__label" }, "Provozovatel"),
    ...groups,
    other,
    h("p", { class: "field__label proto-b__power" }, "Výkon stanice"),
    powerChips,
    powerOther,
  );
}

// ---------------------------------------------------------------- variant C: Place first, the rest in a sheet

let sheetOpen = false;

function variantC(rerender: () => void): HTMLElement {
  const suggestions = h("ul", { class: "proto-suggest" });
  const fillSuggestions = (filter: string): void => {
    suggestions.replaceChildren(
      ...placeSuggestions(filter)
        .slice(0, 4)
        .map((p) => {
          const b = h(
            "button",
            { type: "button", class: "proto-suggest__item" },
            h("span", { class: "proto-suggest__place" }, p.place),
            h("span", { class: "proto-suggest__meta" }, `${operatorLabel(p.operator)} · ${p.power} kW`),
          );
          b.addEventListener("click", () => {
            pickPlace(p.place);
            rerender();
          });
          return h("li", {}, b);
        }),
    );
    suggestions.hidden = extras.place !== "" && placeSuggestions().some((p) => p.place === extras.place);
  };
  const place = textInput("proto-place", extras.place, "Kde jsi nabíjel? (nepovinné)", (v) => {
    extras.place = v;
    fillSuggestions(v);
  });
  fillSuggestions(extras.place);

  const summaryText =
    extras.operator || extras.power.trim()
      ? [extras.operator ? operatorLabel(extras.operator) : "provozovatel ?", extras.power.trim() ? `${extras.power.trim()} kW` : "výkon ?"].join(" · ")
      : "nevyplněno";
  const summary = h(
    "button",
    { type: "button", class: "proto-summary" },
    h("span", { class: "field__label" }, "Provozovatel a výkon"),
    h("span", { class: "proto-summary__value" }, summaryText, h("span", { class: "proto-summary__chev" }, " ›")),
  );
  summary.addEventListener("click", () => {
    sheetOpen = true;
    rerender();
  });

  return h(
    "div",
    { class: "proto-c" },
    fieldBox("proto-place", "Místo", place, suggestions),
    summary,
    sheetOpen ? sheet(rerender) : null,
  );
}

function sheet(rerender: () => void): HTMLElement {
  const close = (): void => {
    sheetOpen = false;
    rerender();
  };
  const row = (label: string, active: boolean, onClick: () => void): HTMLElement => {
    const b = h("button", { type: "button", class: "proto-sheet__row", "aria-checked": String(active), role: "radio" }, label);
    b.addEventListener("click", onClick);
    return b;
  };
  const groups = operatorGroups().map((g) =>
    h(
      "div",
      {},
      h("p", { class: "proto-sheet__group" }, g.title),
      ...g.items.map((i) =>
        row(i.label, !extras.custom && extras.operator === i.name, () => {
          extras.operator = i.name;
          extras.custom = false;
          rerender();
        }),
      ),
    ),
  );
  const done = h("button", { type: "button", class: "button button--primary proto-sheet__done" }, "Hotovo");
  done.addEventListener("click", close);
  const back = h("button", { type: "button", class: "proto-sheet__back", "aria-label": "Zpět" }, "←");
  back.addEventListener("click", close);
  const clear = h("button", { type: "button", class: "zapis__link" }, "Vymazat");
  clear.addEventListener("click", () => {
    extras.operator = "";
    extras.custom = false;
    extras.power = "";
    rerender();
  });

  return h(
    "div",
    { class: "proto-sheet" },
    h("div", { class: "proto-sheet__head" }, back, h("h2", {}, "Provozovatel a výkon"), clear),
    h(
      "div",
      { class: "proto-sheet__body" },
      fieldBox("proto-power", "Výkon stanice", powerInput("proto-power")),
      ...groups,
      h("p", { class: "proto-sheet__group" }, "Jiný"),
      row("Jiný…", extras.custom, () => {
        extras.custom = true;
        extras.operator = "";
        rerender();
      }),
      extras.custom ? textInput("proto-operator-other", extras.operator, "název provozovatele", (v) => (extras.operator = v)) : null,
    ),
    done,
  );
}

// ---------------------------------------------------------------- month detail rows

function monthRow(variant: string, s: FakeSession): HTMLElement {
  const kwh = `${s.kwh} kWh`;
  const op = s.operator ? operatorLabel(s.operator) : "";
  const kw = s.power ? `${s.power} kW` : "";
  const join = (...parts: string[]): string => parts.filter(Boolean).join(" · ");

  if (variant === "B") {
    // Place as the headline next to the date; Operator and power in the detail line.
    return h(
      "li",
      {},
      h(
        "div",
        { class: "session-row session-row--public" },
        h("span", { class: "session-row__head" }, h("span", {}, join(day(s.date), s.place || "veřejně")), h("span", { class: "session-row__cost" }, money(s.amount))),
        h("span", { class: "session-row__detail" }, join(kwh, op, kw)),
      ),
    );
  }
  if (variant === "C") {
    // Operator as a badge in the head, Place as its own line.
    return h(
      "li",
      {},
      h(
        "div",
        { class: "session-row session-row--public" },
        h(
          "span",
          { class: "session-row__head" },
          h("span", { class: "session-row__date" }, day(s.date)),
          op ? h("span", { class: "proto-badge" }, op) : null,
          h("span", { class: "session-row__cost" }, money(s.amount)),
        ),
        s.place ? h("span", { class: "proto-row-place" }, `📍 ${s.place}`) : null,
        h("span", { class: "session-row__detail" }, join(kwh, kw, "veřejně")),
      ),
    );
  }
  // A: today's row, Operator and power appended to the detail line, Place like a note.
  return h(
    "li",
    {},
    h(
      "div",
      { class: "session-row session-row--public" },
      h("span", { class: "session-row__head" }, h("span", { class: "session-row__date" }, day(s.date)), h("span", { class: "session-row__cost" }, money(s.amount))),
      h("span", { class: "session-row__detail" }, join(kwh, op, kw, "veřejně")),
      s.place ? h("span", { class: "session-row__note" }, s.place) : null,
    ),
  );
}
