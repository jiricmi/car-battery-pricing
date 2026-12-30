// PROTOTYPE (ticket #131, throwaway, never merge). Three variants of working
// out the amount in Zápis → Veřejně, `?variant=A|B|C`; `?s=0…6` fills in an example.
//  A: today's form; the estimate fills in "Zaplaceno" by itself.
//  B: a bill with its lines instead of the amount field.
//  C: bands as cards that already show the resulting amount; Rated power preselects one.
import "./prototype.css";
import { emptyPublicDetails, formatCost, formatKwh, formatTyped, localDate, RATED_POWER_PICKS, type PublicDetailsDraft } from "../../core/index.ts";
import { chip, chipRow } from "../../app/chip.ts";
import { h } from "../../app/dom.ts";
import { field } from "../../app/field.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { publicDetailsView } from "../public-details.ts";
import { bandFor, bandTerms, calcText, calculate, czDate, listFor, listName, num, OPERATORS, parseDuration, price, validity, type Band, type Calc, type PriceList } from "./price-lists.ts";

type Draft = { date: string; kwh: string; duration: string; amount: string; idle: string; idleOpen: boolean; manual: boolean; band: string | null; details: PublicDetailsDraft };
type Logged = { date: string; place: string; operator: string; kwh: number; seconds: number | null; band: Band | null; list: string; idle: number; amount: number; estimate: boolean };

const today = (): string => localDate(new Date());
const blank = (): Draft => ({ date: today(), kwh: "", duration: "", amount: "", idle: "", idleOpen: false, manual: false, band: null, details: emptyPublicDetails() });
const example = (operator: string, kw: number, place: string, rest: Partial<Draft>): Draft => ({
  ...blank(),
  ...rest,
  details: { place, operator, operatorOther: false, power: formatTyped(kw), powerOther: !RATED_POWER_PICKS.includes(kw) },
});
const SCENARIOS: [string, () => Draft][] = [
  ["Prázdný formulář", blank],
  ["PRE UFC, 34 min", () => example("PRE", 150, "Zelený park", { kwh: "38,4", duration: "0:34:00" })],
  ["PRE, na dokladu není doba", () => example("PRE", 150, "Zelený park", { kwh: "38,4" })],
  ["E.ON, částka je na dokladu", () => example("E.ON", 75, "E.ON Kaufland Horní Lhota", { kwh: "40,95", duration: "0:50:00", amount: "409,47", manual: true })],
  ["ČEZ 2. 1. 2027 (nový ceník)", () => example("ČEZ", 150, "Humpolec", { date: "2027-01-02", kwh: "45", duration: "0:52:20" })],
  ["Shell, bez doby", () => example("Shell", 150, "Humpolec, Shell u D1", { kwh: "30" })],
  ["Ionity (ceník nemám)", () => example("Ionity", 350, "Humpolec", { kwh: "30", duration: "0:25:00" })],
];
const VARIANTS = { A: "odhad v poli", B: "účtenka", C: "karty pásem" } as const;
type Variant = keyof typeof VARIANTS;
const KEYS = Object.keys(VARIANTS) as Variant[];

const param = (name: string): string | null => new URLSearchParams(location.search).get(name);
const variant = (): Variant => KEYS.find((k) => k === param("variant")) ?? "A";
let scenario = Number(param("s") ?? 1);
if (!SCENARIOS[scenario]) scenario = 1;
let draft = SCENARIOS[scenario]![1]();
const logged: Logged[] = [];

function setParam(name: string, value: string): void {
  const url = new URL(location.href);
  url.searchParams.set(name, value);
  history.replaceState(null, "", url);
}

type Result = {
  list?: PriceList;
  band?: Band;
  calc?: Calc;
  /** What keeps the estimate from being worked out. */
  missing: string;
};
function evaluate(d: Draft): Result {
  const { operator } = d.details;
  if (!operator) return { missing: "Vyberte provozovatele, nebo zadejte částku." };
  const list = listFor(operator, d.date);
  if (!list)
    return { missing: OPERATORS.includes(operator) ? `Pro ${czDate(d.date)} ceník ${operator} nemám. Zadejte částku.` : `Ceník ${operator} nemám. Zadejte částku.` };
  const band = list.bands.find((b) => b.name === d.band) ?? bandFor(list, num(d.details.power));
  if (!band) return { list, missing: "Vyberte pásmo ceníku." };
  const kwh = num(d.kwh);
  if (!kwh) return { list, band, missing: "Zadejte kWh." };
  const seconds = band.feePerMinute === 0 ? 0 : parseDuration(d.duration);
  if (seconds === null) return { list, band, missing: `Zadejte dobu: po ${band.freeMinutes} min se platí ${price(band.feePerMinute)} Kč/min.` };
  return { list, band, calc: calculate(band, kwh, seconds, num(d.idle) ?? 0), missing: "" };
}

const button = (label: string, onTap: () => void, cls = "button"): HTMLButtonElement => {
  const b = h("button", { type: "button", class: cls }, label);
  b.addEventListener("click", onTap);
  return b;
};
const link = (label: string, onTap: () => void) => button(label, onTap, "zapis__link");
const badge = () => h("span", { class: "pl-badge" }, "odhad");
const hint = (...children: (Node | string | null)[]) => h("p", { class: "field__hint" }, ...children);

function idleHint(list: PriceList | undefined): string {
  if (!list?.idle) return "Přičte se k ceně. Jde doplnit i později.";
  if (list.idle.includedInDuration) return `${list.operator} počítá stání už v době nabíjení. Vyplňte, jen když to na faktuře bude navíc.`;
  return `${list.operator} účtuje ${price(list.idle.feePerMinute ?? 0)} Kč/min od ${(list.idle.freeMinutes ?? 0) + 1}. minuty po dobití.`;
}

export function zapisPrototype(ctx: ScreenContext): HTMLElement {
  const v = variant();
  const refresh = () => ctx.nav.refresh();
  const input = (id: string, value: string, placeholder: string, onInput: (value: string) => void, type = "text") => {
    const el = h("input", { class: "field__input", id: `pl-${id}`, type, autocomplete: "off", placeholder, value, inputmode: type === "text" && id !== "duration" ? "decimal" : undefined });
    el.addEventListener("input", () => {
      onInput(el.value);
      update();
    });
    return el;
  };

  const date = field("pl-date", "Datum", input("date", draft.date, "", (x) => (draft.date = x), "date"));
  const kwh = field("pl-kwh", "Nabito (kWh)", input("kwh", draft.kwh, "např. 38,4", (x) => (draft.kwh = x)));
  const durationInput = input("duration", draft.duration, "min nebo h:mm", (x) => (draft.duration = x));
  const durationExtra = h("div");
  const duration = field("pl-duration", "Doba", durationInput, durationExtra);
  const amountInput = input("amount", draft.manual ? draft.amount : "", "např. 364,8", (x) => {
    draft.amount = x;
    draft.manual = x.trim() !== "";
  });
  const amountNote = h("div", { class: "pl-note" });
  const amount = field("pl-amount", "Zaplaceno (Kč)", amountInput, amountNote);
  const details = publicDetailsView({
    idPrefix: "pl",
    doc: ctx.app.doc,
    details: draft.details,
    onChange: (next) => {
      if (next.operator !== draft.details.operator || next.power !== draft.details.power) draft.band = null;
      draft.details = next;
      update();
    },
  }).element;
  const bands = h("div");
  const bill = h("div");
  const idle = h("div");
  const idleInput = input("idle", draft.idle, "např. 40", (x) => (draft.idle = x));
  const idleNote = hint();
  const preview = h("p", { class: "zapis__preview", "aria-live": "polite" });
  const submit = h("button", { type: "submit", class: "button button--primary zapis__submit" }, "Zapsat nabíjení");

  const pickBand = (name: string) => {
    draft.band = name;
    update();
  };

  function update(): void {
    const r = evaluate(draft);
    const own = draft.manual ? num(draft.amount) : null;
    const { list, band, calc } = r;

    durationExtra.replaceChildren(
      ...(band && band.feePerMinute > 0 && draft.duration.trim() === "" && !draft.manual
        ? [chipRow(chip(`do ${band.freeMinutes} min (zdarma)`, false, () => {
            draft.duration = durationInput.value = String(band.freeMinutes);
            update();
          }))]
        : []),
    );

    // Idle: a link until it's wanted.
    idleNote.textContent = idleHint(list);
    if (draft.manual) idle.replaceChildren();
    else if (draft.idleOpen) {
      if (!idle.contains(idleInput)) idle.replaceChildren(field("pl-idle", "Prostoj (Kč, nepovinné)", idleInput, idleNote));
    } else idle.replaceChildren(h("p", { class: "pl-idle-link" }, link("＋ Přidat prostoj (Kč)", () => {
      draft.idleOpen = true;
      update();
      idleInput.focus();
    })));

    if (v === "A") {
      bands.replaceChildren(
        ...(list && !draft.manual
          ? [h("div", { class: "field" },
              h("div", { class: "field__label" }, `Pásmo ceníku ${listName(list)}`),
              chipRow(...list.bands.map((b) => chip(b.name, b === band, () => pickBand(b.name)))),
              band ? hint(bandTerms(band)) : null)]
          : []),
      );
      if (!draft.manual) amountInput.value = calc ? formatTyped(calc.total) : "";
      amountInput.classList.toggle("pl-estimated", !draft.manual && !!calc);
      amountNote.replaceChildren(
        ...(draft.manual
          ? [hint("Částka z dokladu, ceník se nepoužije. ", calc ? link(`Spočítat z ceníku (${formatCost(calc.total)})`, toEstimate) : null)]
          : calc && band && list
            ? [hint(badge(), ` ${calcText(band, num(draft.kwh) ?? 0, calc)}`), hint(`Ceník ${listName(list)}, platí ${validity(list)}. Částku můžete přepsat.`)]
            : [hint(r.missing)]),
      );
    }

    if (v === "B") {
      const line = (label: string, sub: string, value: string, cls = "") =>
        h("div", { class: `pl-line ${cls}` }, h("span", {}, label, sub ? h("small", {}, sub) : null), h("strong", {}, value));
      bill.replaceChildren(
        draft.manual
          ? h("div", {}, amount, list ? link("Spočítat z ceníku", toEstimate) : null)
          : h("div", { class: "pl-bill" },
              h("div", { class: "pl-bill__head" }, list ? `Ceník ${listName(list)}` : "Cena", list ? h("small", {}, `platí ${validity(list)}`) : null),
              list ? chipRow(...list.bands.map((b) => chip(b.name, b === band, () => pickBand(b.name)))) : null,
              calc && band
                ? h("div", {},
                    line("Energie", `${formatKwh(num(draft.kwh) ?? 0)} × ${price(band.pricePerKwh)} Kč`, formatCost(calc.energy)),
                    line("Čas nad limit", calc.over ? `${calc.over} min × ${price(band.feePerMinute)} Kč (${band.freeMinutes} min zdarma)` : `${band.feePerMinute === 0 ? "poplatek neuvádí" : `vešlo se do ${band.freeMinutes} min zdarma`}`, formatCost(calc.fee)),
                    calc.idle ? line("Prostoj", "zadáno ručně", formatCost(calc.idle)) : null,
                    line("Celkem", "odhad podle ceníku", `≈ ${formatCost(calc.total)}`, "pl-line--total"))
                : hint(r.missing),
              h("p", { class: "pl-idle-link" }, link("Znám přesnou částku", () => {
                draft.manual = true;
                draft.amount = amountInput.value = "";
                update();
                amountInput.focus();
              }))),
      );
      amountNote.replaceChildren(hint("Částka z dokladu má přednost před ceníkem."));
    }

    if (v === "C") {
      const kwhValue = num(draft.kwh);
      const seconds = parseDuration(draft.duration);
      bands.replaceChildren(
        h("div", { class: "field" },
          h("div", { class: "field__label" }, list ? `Pásmo: ceník ${listName(list)}, platí ${validity(list)}` : "Cena"),
          h("div", { class: "pl-cards" },
            ...(list?.bands ?? []).map((b) => {
              const c = kwhValue && (seconds !== null || b.feePerMinute === 0) ? calculate(b, kwhValue, seconds ?? 0, num(draft.idle) ?? 0) : null;
              const card = button("", () => {
                draft.manual = false;
                draft.amount = amountInput.value = "";
                pickBand(b.name);
              }, "pl-card");
              card.setAttribute("aria-pressed", String(b === band && !draft.manual));
              card.append(
                h("span", { class: "pl-card__name" }, b.name),
                h("span", { class: "pl-card__sum" }, c ? `≈ ${formatCost(c.total)}` : "–"),
                h("small", {}, bandTerms(b)),
                c && c.over > 0 ? h("small", { class: "pl-card__over" }, `z toho ${c.over} min navíc = ${formatCost(c.fee)}`) : "",
              );
              return card;
            })),
          !list || !calc ? hint(r.missing) : null),
      );
      amountNote.replaceChildren(hint(draft.manual ? "Platí tahle částka, ceník se nepoužije." : "Nechte prázdné, když ji neznáte."));
    }

    const total = own ?? calc?.total ?? null;
    preview.replaceChildren(
      ...(total === null || !num(draft.kwh) ? [] : [`${own === null ? "≈ " : ""}${formatCost(total)}${own === null ? " " : ""}`, own === null ? badge() : ""]),
    );
    submit.disabled = total === null || !num(draft.kwh);
  }

  function toEstimate(): void {
    draft.manual = false;
    draft.amount = "";
    update();
  }

  const pair = h("div", { class: "zapis__mode-fields" }, kwh, duration);
  const body =
    v === "A" ? [date, pair, details, bands, idle, amount]
    : v === "B" ? [date, pair, details, bill, idle]
    : [date, details, pair, bands, idle, amount];
  const form = h("form", { class: `card zapis pl-${v}`, novalidate: true },
    h("p", { class: "pl-kind" }, "Veřejně"),
    ...body, preview, submit);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const r = evaluate(draft);
    logged.unshift({
      date: draft.date, place: draft.details.place, operator: draft.details.operator, kwh: num(draft.kwh) ?? 0,
      seconds: parseDuration(draft.duration) ?? (r.band?.feePerMinute === 0 ? 0 : null), band: draft.manual ? null : r.band ?? null, list: r.list ? `${listName(r.list)}, ${validity(r.list)}` : "",
      idle: draft.manual ? 0 : num(draft.idle) ?? 0, amount: draft.manual ? num(draft.amount) ?? 0 : r.calc?.total ?? 0, estimate: !draft.manual,
    });
    draft = blank();
    showToast("Zapsáno (jen v prototypu)");
    refresh();
  });
  update();

  return h("div", {}, form, loggedList(ctx), bar(refresh));
}

function loggedList(ctx: ScreenContext): HTMLElement {
  return h("div", {},
    h("h2", { class: "card__title" }, "Takhle by to bylo v detailu měsíce"),
    logged.length === 0 ? h("p", { class: "screen__empty" }, "Zapište nabíjení a klepněte na něj.") : null,
    h("ul", { class: "session-list" }, ...logged.map((s) => {
      const row = button("", () => ctx.nav.push(sessionPage(s)), "session-row session-row--button session-row--public");
      row.append(
        h("span", { class: "session-row__head" },
          h("span", { class: "session-row__date" }, `${czDate(s.date)} · ${s.place || "veřejně"}`),
          h("span", { class: "session-row__cost" }, s.estimate ? "≈ " : "", formatCost(s.amount))),
        h("span", { class: "session-row__detail" }, [formatKwh(s.kwh), s.operator, s.band?.name].filter(Boolean).join(" · "), " ", s.estimate ? badge() : ""),
      );
      return h("li", {}, row);
    })));
}

/** Correcting an estimate later: the invoice's amount, or idle time added to it. */
function sessionPage(s: Logged): Page {
  return {
    render(ctx) {
      const amount = h("input", { class: "field__input", id: "pl-real", inputmode: "decimal", placeholder: formatTyped(s.amount), value: s.estimate ? "" : formatTyped(s.amount) });
      const idle = h("input", { class: "field__input", id: "pl-late-idle", inputmode: "decimal", placeholder: "např. 40", value: s.idle ? formatTyped(s.idle) : "" });
      const text = h("p", { class: "zapis__preview" });
      const calc = () => (s.band && s.seconds !== null ? calculate(s.band, s.kwh, s.seconds, num(idle.value) ?? 0) : null);
      const show = () => {
        const c = calc();
        const real = num(amount.value);
        text.textContent = real !== null ? `Podle faktury: ${formatCost(real)}` : c && s.band ? calcText(s.band, s.kwh, c) : "";
      };
      amount.addEventListener("input", show);
      idle.addEventListener("input", show);
      show();
      const done = (change: Partial<Logged>) => {
        Object.assign(s, change);
        ctx.nav.back();
      };
      const save = button("Uložit", () => {
        const real = num(amount.value);
        done(real !== null ? { amount: real, estimate: false } : { idle: num(idle.value) ?? 0, amount: calc()?.total ?? s.amount });
      }, "button button--primary");
      return h("section", {}, pageHeader(ctx, "Upravit nabíjení", save),
        h("div", { class: "screen" }, h("div", { class: "card" },
          h("p", {}, `${czDate(s.date)} · ${s.place || "veřejně"} · ${s.operator}`),
          s.band ? hint(`Ceník ${s.list}, pásmo ${s.band.name}`) : null,
          text,
          s.estimate ? field("pl-late-idle", "Prostoj (Kč, nepovinné)", idle) : null,
          field("pl-real", "Částka z faktury (Kč)", amount, s.estimate ? hint("Přepíše odhad.") : null),
          s.estimate ? button("Odhad sedí", () => done({ estimate: false, idle: num(idle.value) ?? 0, amount: calc()?.total ?? s.amount })) : null)));
    },
  };
}

function bar(refresh: () => void): HTMLElement {
  const go = (step: number) => {
    setParam("variant", KEYS[(KEYS.indexOf(variant()) + step + KEYS.length) % KEYS.length]!);
    refresh();
  };
  onkeydown = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || !document.querySelector(".pl-bar")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  };
  const select = h("select", { "aria-label": "Příklad" }, ...SCENARIOS.map(([name], i) => h("option", { value: String(i), selected: i === scenario }, name)));
  select.addEventListener("change", () => {
    scenario = Number(select.value);
    setParam("s", select.value);
    draft = SCENARIOS[scenario]![1]();
    refresh();
  });
  return h("div", { class: "pl-bar" }, button("‹", () => go(-1), ""), h("b", {}, `${variant()} · ${VARIANTS[variant()]}`), button("›", () => go(1), ""), select);
}
