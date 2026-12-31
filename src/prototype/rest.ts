// PROTOTYPE (#149): the picked direction on the remaining screens. Made-up data; Price list edits stay in memory.
import backSvg from "lucide-static/icons/arrow-left.svg?raw";
import alertSvg from "lucide-static/icons/triangle-alert.svg?raw";
import nextSvg from "lucide-static/icons/chevron-right.svg?raw";
import { formatCost, formatKwh, formatTyped } from "../core/index.ts";
import { h } from "../app/dom.ts";
import { editForm, f, kindSwitch, readout } from "./b.ts";
import { btn, closeEditor, editing, F, F0, icon, impact, later, live, preview, S, set, settingsError, toast, toggle, wrong } from "./model.ts";
import { addVersion, listFor, num, OPERATORS, originalOf, plansOf, price, shiftDay, store, validity, versionsOf, type Band, type PriceList } from "./price-lists.ts";

const TODAY = "2026-12-31";
const p = (...text: (Node | string | null)[]) => h("p", {}, ...text);
const hint = (text: string) => h("p", { class: "hint" }, text);
const section = (title: string, ...children: (Node | null)[]) => h("section", { class: "part" }, h("h2", {}, title), ...children);
export const header = (title: string, back: () => void) => {
  const b = btn("back", back, icon(backSvg));
  b.setAttribute("aria-label", "Zpět");
  return h("header", {}, b, h("h1", {}, title));
};
/** Two taps; reverts after 4 s. */
function twoStep(label: string, confirm: () => void, armed = false): HTMLButtonElement {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const show = (on: boolean) => { b.textContent = on ? "Opravdu smazat?" : label; b.toggleAttribute("data-armed", on); };
  const b = btn("alt danger", () => {
    clearTimeout(timer);
    if (b.hasAttribute("data-armed")) { show(false); confirm(); return; }
    show(true);
    timer = setTimeout(() => show(false), 4000);
  });
  show(armed);
  return b;
}
const errorLine = (text: string) => h("p", { class: "error", role: "alert" }, icon(alertSvg), h("span", {}, text));

// Restore: the same panel under its button on the first run, in Nastavení and in the banner.
const restoreButton = (label = "Obnovit ze zálohy") => btn("alt", () => set({ restore: "preview" }), label);
function restorePanel(): HTMLElement | null {
  if (S.restore === "rejected") return errorLine("Zálohu nejde obnovit: Nejde o data aplikace Nabito.");
  if (S.restore !== "preview") return null;
  return h("div", { class: "box" },
    h("h3", {}, "zaloha-2026-12-22.json"), h("small", {}, "Uloženo 22. 12. 2026 14:05"),
    h("dl", {}, h("dt", {}, "Nabíjení"), h("dd", {}, "42", h("small", {}, "doma 30, veřejně 12")), h("dt", {}, "Období"), h("dd", {}, "3. 2. 2026 – 20. 12. 2026")),
    p(`Všechna současná data se nahradí obsahem zálohy, nic se neslučuje.${S.first ? "" : " Předtím se uloží do složky pro zálohy (Nabito zálohy)."}`),
    h("div", { class: "pair" }, btn("go", () => { set({ restore: "", first: false, broken: false, empty: false }); toast("Data obnovena ze zálohy"); }, "Obnovit"), btn("alt", () => set({ restore: "" }), "Zrušit")));
}
export const firstRun = () => !S.first ? null : h("section", { class: "box" }, h("h2", {}, "Máte zálohu?"),
  p("Pokud jste aplikaci už používali, vyberte složku se zálohami (např. na Disku Google nebo Dokumenty/Nabijeni). Data se z ní obnoví a zálohy se budou dál ukládat tam."),
  btn("go", later, "Vybrat složku pro zálohy"), restoreButton("Obnovit ze souboru"), restorePanel());
export const banner = () => !S.broken ? null : h("div", { class: "banner", role: "alert" },
  h("h2", {}, icon(alertSvg), "Data nejsou platný JSON."),
  p("Data v telefonu zůstávají beze změny a nic se neukládá, dokud je neobnovíte ze zálohy nebo nezačnete s prázdnými daty."),
  h("div", { class: "stack" }, restoreButton(), btn("alt", () => set({ startEmpty: !S.startEmpty }), "Začít s prázdnými daty")),
  restorePanel(),
  S.startEmpty ? h("div", { class: "box" }, p("Uložená data se přepíšou výchozími (žádná nabíjení, cena nenastavená). Nečitelná data se předtím uloží do složky pro zálohy (Nabito zálohy)."),
    twoStep("Smazat a začít znovu", () => { set({ broken: false, startEmpty: false, first: true }); toast("Začínáte s prázdnými daty"); })) : null);

// Session editor
export const editor = () => h("main", { class: "b editor" },
  header("Nabíjení", closeEditor),
  h("div", { class: "panel pinned" }, kindSwitch(), live("readout", readout)),
  editForm(),
  S.kind === "home" ? section("Platilo při zápisu", h("div", { class: "grid" }, f("ePrice", "Cena (Kč/kWh)", "wide"), ...(S.mode === "pct" ? [f("eCap", "Kapacita baterie (kWh)"), f("eLoss", "Ztráty při nabíjení (%)")] : []))) : null,
  twoStep("Smazat nabíjení", () => { closeEditor(); toast("Nabíjení smazáno"); }, S.armed),
  live("foot", () => {
    const bad = wrong();
    const save = btn("go", () => {
      const total = impact().at(-1)!;
      closeEditor();
      toast(`Uloženo · Prosinec 2026: Celkem ${formatCost(total[1]).replace(" Kč", "")} → ${formatCost(total[2])}`);
    }, "Uložit");
    save.disabled = !preview();
    return [bad ? errorLine(bad.text) : h("dl", { class: "impact" }, h("dt", { class: "of" }, "Prosinec 2026"), ...impact().flatMap(([label, a, b]) => [h("dt", {}, label), h("dd", {}, a === b ? formatCost(a) : `${formatCost(a).replace(/\s*Kč/, "")} → `, a === b ? null : h("b", {}, formatCost(b)))])), save];
  }));
export const beforeText = () => { const now = preview(); return now && Math.abs(now.cost - editing.cost) < 0.005 ? "beze změny" : `předtím ${editing.kind !== S.kind ? (editing.kind === "home" ? "Doma " : "Veřejně ") : ""}${formatCost(editing.cost)}`; };

// Nastavení
const BACKUP = {
  ok: ["Nabito zálohy", " (Disk Google)", "Po každé změně se data uloží do této složky. Nahrání mimo telefon zajišťuje aplikace Disk Google."],
  phone: ["Dokumenty/Nabijeni", " (v telefonu)", "Po každé změně se data uloží jen do tohoto telefonu (Dokumenty/Nabijeni). Při ztrátě nebo výměně telefonu by se ztratila; vyberte složku na Disku Google nebo jinde mimo telefon. Vytvořte pro zálohy vlastní podsložku."],
};
function backup(): HTMLElement {
  const [folder, where, text] = BACKUP[S.backup === "phone" ? "phone" : "ok"] as [string, string, string];
  const warn = (title: string, rest: string, button: HTMLElement | null = null) => h("div", { class: "box warning", role: "alert" }, h("h3", {}, icon(alertSvg), title), p(rest), button);
  return section("Záloha",
    S.backup === "unavailable" ? warn("Složka pro zálohy není dostupná.", "Aplikace už nemá přístup ke složce Nabito zálohy (Disk Google). Poslední záloha: 22. 12. 2026 14:05. Data v aplikaci jsou uložená.", btn("go", later, "Vybrat složku znovu"))
      : S.backup === "failed" ? warn("Poslední záloha se nepovedla (31. 12. 2026 9:12).", "Zkusí se znovu při další změně. Poslední záloha: 22. 12. 2026 14:05. Data v aplikaci jsou uložená.")
      : null,
    h("dl", {}, ...(S.backup === "ok" || S.backup === "phone" ? [h("dt", {}, "Poslední záloha"), h("dd", {}, "22. 12. 2026 14:05")] : []), h("dt", {}, "Složka pro zálohy"), h("dd", {}, folder, h("small", {}, where.trim().slice(1, -1)))),
    hint(text),
    h("div", { class: "stack" }, S.backup === "phone" ? btn("go", later, "Vybrat složku pro zálohy") : S.backup === "unavailable" ? null : btn("alt", later, "Změnit složku"), btn("alt", later, "Sdílet zálohu"), restoreButton()),
    restorePanel());
}
export const settings = () => h("main", { class: "b" }, h("div", { class: "topline" }, h("h1", {}, "Nastavení")),
  section("Nabíjení doma",
    f("price", "Cena za kWh (Kč, včetně DPH)", "big", "Kolik platíte za 1 kWh v nízkém tarifu, včetně distribuce, poplatků a DPH. Stálé měsíční platby (jistič) nepočítejte."),
    h("h3", {}, "Baterie (jen pro zápis v procentech)"),
    h("div", { class: "grid" }, f("cap", "Kapacita (kWh)"), f("loss", "Ztráty při nabíjení (%)")),
    live("stack", () => {
      const bad = settingsError();
      const save = btn("go", () => toast(["price", "cap", "loss"].every((k) => F[k as "price"] === F0[k as "price"]) ? "Beze změny" : `Uloženo: cena ${F0.price} → ${F.price} Kč/kWh`), "Uložit");
      save.disabled = !!bad;
      return [bad ? errorLine(bad.text) : null, save];
    }),
    hint("Změna se týká jen nových nabíjení, zapsaná se nepřepočítají.")),
  section("Ceníky veřejného nabíjení", h("ul", { class: "rows" }, ...OPERATORS.map((op) => {
    const now = listFor(op, TODAY);
    const next = versionsOf(op).find((l) => l.validFrom > TODAY);
    return h("li", {}, btn("", () => set({ page: "operator", op }, true), h("span", { class: "name" }, `${op} `, h("i", {}, store.plan[op] ?? ""), mark(now)), icon(nextSvg),
      h("small", {}, now ? `${now.bands.map((b) => price(b.pricePerKwh)).join(" / ")} Kč/kWh` : "Dnes žádný neplatí"), now ? h("small", {}, `platí ${validity(now)}`) : null,
      next ? h("small", { class: "next" }, `Nový ceník ${validity(next)}`) : null));
  })), hint("Ceníky jsou součástí appky a obnoví se s její novou verzí. Použije se ten, který platil v den nabíjení.")),
  backup(),
  h("footer", {}, p("Nabito · verze 1.3 (7)"), p("Vytvořil jiricmi")));

// Price lists
const mark = (l?: PriceList) => (l?.edited ? h("em", { class: "tag" }, l.edited === "own" ? "vlastní" : "upraveno") : null);
let draft: { list: PriceList; isNew: boolean } | null = null;
const edit = (list: PriceList, isNew: boolean) => { draft = { list, isNew }; set({ page: "prices" }, true); };
const terms = (b: Band) => (b.feePerMinute === 0 ? "poplatek za minuty neuvádí" : `${b.freeMinutes} min zdarma, pak ${price(b.feePerMinute)} Kč/min`);
export function operatorPage(): HTMLElement {
  const plans = plansOf(S.op);
  const plan = plans.find((l) => l.plan === store.plan[S.op])!;
  return h("main", { class: "b" }, header(`Ceník ${S.op}`, () => set({ page: "" }, true)),
    plans.length > 1 ? h("div", { class: "form" }, h("div", {}, h("p", { class: "label" }, "Váš tarif"), h("div", { class: "chips flat" }, ...plans.map((l) => toggle("chip", l === plan, () => { store.plan[S.op] = l.plan; set({}); }, l.plan)))),
      p(plan.planNote), hint("V Zápisu se počítá s tímto tarifem. Měsíční poplatek se do ceny nabíjení nezapočítává.")) : hint(plan.planNote),
    ...versionsOf(S.op).map((l) => {
      const now = l.validFrom <= TODAY && (l.validTo === null || l.validTo >= TODAY);
      return h("section", { class: "part" },
        h("h2", {}, validity(l)), h("p", { class: "tags" }, h("em", { class: `tag ${now ? "now" : ""}` }, now ? "platí teď" : l.validFrom > TODAY ? "bude platit" : "už neplatí"), mark(l)),
        h("ul", { class: "rows" }, ...l.bands.map((b) => h("li", { class: "bandrow" }, h("span", { class: "name" }, b.name), h("span", { class: "sum" }, price(b.pricePerKwh), h("small", {}, " Kč/kWh")), h("small", {}, terms(b)),
          b.night ? h("small", {}, `V noci ${b.night.from}–${b.night.to}: ${price(b.night.pricePerKwh)} Kč/kWh, ${price(b.night.feePerMinute)} Kč/min. Odhad počítá s denní sazbou.`) : null))),
        h("div", { class: "stack" }, btn("alt", () => edit(l, false), "Upravit"),
          l.edited === "edited" ? btn("alt", () => { Object.assign(l, structuredClone(originalOf(l)), { edited: undefined, validTo: l.validTo }); set({}); }, "Vrátit původní") : null,
          l.edited === "own" ? twoStep("Smazat", () => { store.lists.splice(store.lists.indexOf(l), 1); const last = versionsOf(S.op)[0]; if (last) last.validTo = null; set({}); toast("Ceník smazán"); }) : null));
    }),
    h("section", { class: "part" }, btn("alt", () => { const base = versionsOf(S.op)[0]!; edit({ ...structuredClone(base), validFrom: [shiftDay(TODAY, 1), shiftDay(base.validFrom || TODAY, 1)].sort()[1]!, validTo: null, source: null, edited: "own" }, true); }, "＋ Nový ceník od…")));
}
export function pricesPage(): HTMLElement {
  const { list, isNew } = draft && draft.list.operator === S.op ? draft : { list: listFor(S.op, TODAY)!, isNew: false };
  const cell = (id: string, label: string, value: string, type = "text") => { const input = h("input", { id, type, value, inputmode: type === "text" ? "decimal" : undefined, autocomplete: "off" }); return { input, el: h("div", { class: "cell" }, h("label", { class: "tile", for: id }, h("span", {}, label), input)) }; };
  const from = cell("pl-from", "Platí od", list.validFrom, "date");
  const rows = list.bands.map((b, i) => [cell(`p${i}`, "Kč/kWh", formatTyped(b.pricePerKwh)), cell(`m${i}`, "Min zdarma", formatTyped(b.freeMinutes)), cell(`f${i}`, "Kč/min pak", formatTyped(b.feePerMinute))]);
  const back = () => { draft = null; set({ page: "operator" }, true); };
  return h("main", { class: "b" }, header(isNew ? "Nový ceník" : "Upravit ceník", back),
    h("p", { class: "hint" }, `${list.operator} ${list.plan}${isNew ? "" : `, platí ${validity(list)}`}`),
    isNew ? h("div", { class: "form" }, from.el, hint("Dosavadní ceník skončí den předtím.")) : null,
    ...list.bands.map((b, i) => h("div", { class: "form" }, h("h2", {}, b.name), h("div", { class: "grid three" }, ...rows[i]!.map((c) => c.el)))),
    hint("Změna neovlivní už zapsaná nabíjení."),
    h("div", { class: "foot" }, btn("go", () => {
      const bands = list.bands.map((b, i) => { const [a, m, x] = rows[i]!.map((c) => num(c.input.value)); return { ...b, pricePerKwh: a ?? b.pricePerKwh, freeMinutes: m ?? b.freeMinutes, feePerMinute: x ?? b.feePerMinute }; });
      if (isNew && from.input.value <= versionsOf(S.op)[0]!.validFrom) return toast("Musí začínat později než poslední ceník.", true);
      if (isNew) addVersion({ ...list, bands, validFrom: from.input.value });
      else Object.assign(list, { bands, edited: list.edited ?? "edited" });
      back();
      toast("Uloženo");
    }, "Uložit")));
}
export const emptyMonth = () => h("div", { class: "panel" }, h("span", { class: "when" }, "Prosinec 2026 · tento měsíc"), h("span", { class: "huge off" }, "0,00 Kč"), h("span", { class: "kwh" }, formatKwh(0)), h("span", { class: "cells" }, ...Array.from({ length: 30 }, () => h("i"))), h("p", {}, "Zatím žádné nabíjení."));
