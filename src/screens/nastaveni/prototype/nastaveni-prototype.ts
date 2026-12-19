// PROTOTYPE (throwaway, never merge): ticket #53 "Car in Nastavení".
// Three variants of the Nastavení tab holding the one Car next to Cena za kWh
// and Záloha, switchable via `?variant=A|B|C` on the existing Nastavení tab.
// State is in memory only (seeded from the real document); nothing is saved.
import "./prototype.css";
import { formatDecimal, formatPricePerKwh, formatTyped, lastUsedCarId, parseDecimal } from "../../../core/index.ts";
import { checkCapLoss } from "../../../core/car-fields.ts";
import { h } from "../../../app/dom.ts";
import { field } from "../../../app/field.ts";
import { pageHeader } from "../../../app/page-header.ts";
import { prototypeSwitcher } from "../../../app/prototype-switcher.ts";
import type { Page, ScreenContext } from "../../../app/screen.ts";
import { showToast } from "../../../app/toast.ts";
import { backupSection } from "../backup-section.ts";
import { invoiceCalculator } from "../invoice-calculator.ts";

const VARIANTS = [
  { key: "A", name: "Samostatné karty" },
  { key: "B", name: "Nabíjení doma, bez názvu" },
  { key: "C", name: "Přehled + stránky" },
] as const;

type State = { price: number | null; name: string; cap: number; loss: number };
let state: State | null = null;

function seed(ctx: ScreenContext): State {
  if (state) return state;
  const { doc } = ctx.app;
  // v1 → v2 proposal: the last used Car survives, else the first one.
  const id = lastUsedCarId(doc);
  const car = doc.cars.find((candidate) => candidate.id === id) ?? doc.cars[0];
  state = {
    price: doc.settings.price ?? 4.03,
    name: car?.name ?? "Moje auto",
    cap: car?.cap ?? 52,
    loss: car?.loss ?? 12,
  };
  return state;
}

export function nastaveniPrototype(ctx: ScreenContext, variant: string): HTMLElement {
  const s = seed(ctx);
  const body =
    variant === "B" ? variantB(ctx, s) : variant === "C" ? variantC(ctx, s) : variantA(ctx, s);
  return h(
    "section",
    { class: "screen" },
    h("h1", { class: "screen__title" }, "Nastavení"),
    body,
    preview(s, variant !== "B"),
    prototypeSwitcher(VARIANTS, VARIANTS.some((v) => v.key === variant) ? variant : "A", () => ctx.nav.refresh()),
  );
}

// ---------------------------------------------------------------- helpers

const NOTE_NEW_ONLY = "Změna se týká jen nových nabíjení, zapsaná se nepřepočítají.";

function textInput(id: string, value: string, attrs: Record<string, string> = {}): HTMLInputElement {
  return h("input", { class: "field__input", id, type: "text", autocomplete: "off", value, ...attrs }) as HTMLInputElement;
}

function checkPrice(text: string): { ok: true; price: number } | { ok: false; error: string } {
  if (text.trim() === "") return { ok: false, error: "Zadejte cenu za kWh." };
  const price = parseDecimal(text);
  if (price === null) return { ok: false, error: "Cena musí být číslo, např. 4,03." };
  if (price <= 0) return { ok: false, error: "Cena musí být větší než 0." };
  return { ok: true, price };
}

type CarCheck = { ok: true; name: string; cap: number; loss: number } | { ok: false; error: string };

function checkCar(name: string | null, cap: string, loss: string): CarCheck {
  if (name !== null && name.trim() === "") return { ok: false, error: "Zadejte název auta." };
  const capLoss = checkCapLoss({ cap, loss });
  if (!capLoss.ok) return capLoss;
  return { ok: true, name: name?.trim() ?? "", cap: capLoss.cap, loss: capLoss.loss };
}

function carSpec(s: State): string {
  return `${formatTyped(s.cap)} kWh · ztráty ${formatTyped(s.loss)} %`;
}

/** Car fields with live validation; `withName` false drops "Název". */
function carFields(s: State, withName: boolean, onChange: (check: CarCheck) => void) {
  const name = textInput("car-name", s.name, { placeholder: "např. Zoe" });
  const cap = textInput("car-cap", formatTyped(s.cap), { inputmode: "decimal", placeholder: "např. 52,5" });
  const loss = textInput("car-loss", formatTyped(s.loss), { inputmode: "decimal", placeholder: "např. 12" });
  const check = (): CarCheck => checkCar(withName ? name.value : null, cap.value, loss.value);
  for (const input of [name, cap, loss]) input.addEventListener("input", () => onChange(check()));
  return {
    check,
    elements: [
      withName ? field("car-name", "Název", name) : null,
      field("car-cap", "Kapacita baterie (kWh)", cap),
      field("car-loss", "Ztráty při nabíjení (%)", loss),
    ],
  };
}

function changes(before: State, after: State, withName: boolean): string[] {
  const out: string[] = [];
  if (before.price !== after.price && after.price !== null)
    out.push(`cena ${before.price === null ? "–" : formatDecimal(before.price, 2)} → ${formatPricePerKwh(after.price)}`);
  if (withName && before.name !== after.name) out.push(`název ${before.name} → ${after.name}`);
  if (before.cap !== after.cap) out.push(`kapacita ${formatTyped(before.cap)} → ${formatTyped(after.cap)} kWh`);
  if (before.loss !== after.loss) out.push(`ztráty ${formatTyped(before.loss)} → ${formatTyped(after.loss)} %`);
  return out;
}

/** Today's "Cena za kWh" card, in memory. */
function priceCard(ctx: ScreenContext, s: State, onSaved?: () => void) {
  const input = textInput("price", s.price === null ? "" : formatDecimal(s.price, 2), {
    inputmode: "decimal",
    placeholder: "např. 4,03",
  });
  const error = h("p", { class: "field__error", "aria-live": "polite" });
  const save = h("button", { class: "button button--primary", type: "submit" }, "Uložit");
  const form = h(
    "form",
    { class: "card", novalidate: true },
    h("h2", { class: "card__title" }, "Cena za kWh"),
    h("p", {}, s.price === null ? "Cena zatím není nastavená." : `Aktuální cena: ${formatPricePerKwh(s.price)}`),
    field("price", "Nová cena (Kč/kWh, včetně DPH)", input, error),
    save,
    h("p", { class: "card__hint" }, NOTE_NEW_ONLY),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const check = checkPrice(input.value);
    if (!check.ok) {
      error.textContent = check.error;
      return;
    }
    s.price = check.price;
    showToast(`Cena uložena: ${formatPricePerKwh(check.price)}`);
    if (onSaved) onSaved();
    else ctx.nav.refresh();
  });
  input.addEventListener("input", () => (error.textContent = ""));
  return {
    element: form,
    fill(value: number) {
      input.value = formatDecimal(value, 2);
    },
  };
}

function calculatorFor(price: { element: HTMLElement; fill(value: number): void }): HTMLElement {
  return invoiceCalculator((value) => {
    price.fill(value);
    price.element.scrollIntoView({ block: "nearest", behavior: "smooth" });
    showToast("Cena vložena, uložte ji tlačítkem Uložit");
  });
}

// ---------------------------------------------------------------- A
// Separate cards, each with its own Uložit and note. Order:
// Cena za kWh, Výpočet z faktury, Auto, Záloha.

function variantA(ctx: ScreenContext, s: State): HTMLElement {
  const price = priceCard(ctx, s);

  const error = h("p", { class: "field__error", "aria-live": "polite" });
  const save = h("button", { class: "button button--primary", type: "submit" }, "Uložit");
  const car = carFields(s, true, (check) => {
    save.disabled = !check.ok;
    error.textContent = check.ok ? "" : check.error;
  });
  const carForm = h(
    "form",
    { class: "card", novalidate: true },
    h("h2", { class: "card__title" }, "Auto"),
    ...car.elements,
    error,
    save,
    h("p", { class: "card__hint" }, "Kapacita a ztráty se použijí jen při zápisu v procentech. " + NOTE_NEW_ONLY),
  );
  carForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const check = car.check();
    if (!check.ok) return;
    const before = { ...s };
    Object.assign(s, { name: check.name, cap: check.cap, loss: check.loss });
    const changed = changes(before, s, true);
    showToast(changed.length ? `Auto uloženo: ${changed.join(", ")}` : "Beze změny");
    ctx.nav.refresh();
  });

  return h("div", {}, price.element, calculatorFor(price), carForm, backupSection(ctx));
}

// ---------------------------------------------------------------- B
// No Car name at all: capacity and losses are just parameters of Home
// charging, grouped with the price in one "Nabíjení doma" card, one Uložit,
// one note at the bottom. Calculator below the card, Záloha last.

function variantB(ctx: ScreenContext, s: State): HTMLElement {
  const priceInput = textInput("price", s.price === null ? "" : formatDecimal(s.price, 2), {
    inputmode: "decimal",
    placeholder: "např. 4,03",
  });
  const error = h("p", { class: "field__error", "aria-live": "polite" });
  const save = h("button", { class: "button button--primary", type: "submit" }, "Uložit");

  const check = (): { ok: true; price: number; cap: number; loss: number } | { ok: false; error: string } => {
    const price = checkPrice(priceInput.value);
    if (!price.ok) return price;
    const car = car_.check();
    if (!car.ok) return car;
    return { ok: true, price: price.price, cap: car.cap, loss: car.loss };
  };
  const update = (): void => {
    const result = check();
    save.disabled = !result.ok;
    error.textContent = result.ok ? "" : result.error;
  };
  const car_ = carFields(s, false, update);
  priceInput.addEventListener("input", update);

  const form = h(
    "form",
    { class: "card", novalidate: true },
    h("h2", { class: "card__title" }, "Nabíjení doma"),
    field("price", "Cena za kWh (Kč, včetně DPH)", priceInput),
    h("p", { class: "proto-nastaveni__group" }, "Baterie (jen pro zápis v procentech)"),
    ...car_.elements,
    error,
    save,
    h("p", { class: "card__hint" }, NOTE_NEW_ONLY),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = check();
    if (!result.ok) return;
    const before = { ...s };
    Object.assign(s, { price: result.price, cap: result.cap, loss: result.loss });
    const changed = changes(before, s, false);
    showToast(changed.length ? `Uloženo: ${changed.join(", ")}` : "Beze změny");
    ctx.nav.refresh();
  });

  const calculator = invoiceCalculator((value) => {
    priceInput.value = formatDecimal(value, 2);
    update();
    form.scrollIntoView({ block: "nearest", behavior: "smooth" });
    showToast("Cena vložena, uložte ji tlačítkem Uložit");
  });

  return h("div", {}, form, calculator, backupSection(ctx));
}

// ---------------------------------------------------------------- C
// Overview of tappable rows (current values at a glance), each opening a
// full-screen page with its own Uložit in the header and the note.
// Záloha stays inline below the rows.

function variantC(ctx: ScreenContext, s: State): HTMLElement {
  const row = (title: string, value: string, hint: string, page: Page): HTMLElement => {
    const button = h(
      "button",
      { class: "card proto-nastaveni__row", type: "button" },
      h("span", { class: "proto-nastaveni__row-title" }, title),
      h("span", { class: "proto-nastaveni__row-value" }, value),
      h("span", { class: "proto-nastaveni__row-hint" }, hint),
      h("span", { class: "proto-nastaveni__chevron", "aria-hidden": "true" }, "›"),
    );
    button.addEventListener("click", () => ctx.nav.push(page));
    return button;
  };
  return h(
    "div",
    {},
    row(
      "Cena za kWh",
      s.price === null ? "Nenastaveno" : formatPricePerKwh(s.price),
      "Domácí nabíjení · výpočet z faktury",
      pricePage(s),
    ),
    row("Auto", s.name, carSpec(s), carPage(s)),
    backupSection(ctx),
  );
}

function pricePage(s: State): Page {
  return {
    render(ctx) {
      // Saving goes back to the overview.
      const price = priceCard(ctx, s, () => ctx.nav.back());
      return h("section", {}, pageHeader(ctx, "Cena za kWh"), h("div", { class: "screen" }, price.element, calculatorFor(price)));
    },
  };
}

function carPage(s: State): Page {
  return {
    render(ctx) {
      const error = h("p", { class: "field__error", "aria-live": "polite" });
      const save = h("button", { class: "button button--primary", type: "button" }, "Uložit");
      const car = carFields(s, true, (check) => {
        save.disabled = !check.ok;
        error.textContent = check.ok ? "" : check.error;
      });
      save.addEventListener("click", () => {
        const check = car.check();
        if (!check.ok) return;
        const before = { ...s };
        Object.assign(s, { name: check.name, cap: check.cap, loss: check.loss });
        const changed = changes(before, s, true);
        showToast(changed.length ? `Auto uloženo: ${changed.join(", ")}` : "Beze změny");
        ctx.nav.back();
      });
      return h(
        "section",
        {},
        pageHeader(ctx, "Auto", save),
        h(
          "div",
          { class: "screen" },
          h(
            "div",
            { class: "card" },
            ...car.elements,
            error,
            h("p", { class: "card__hint" }, "Kapacita a ztráty se použijí jen při zápisu v procentech."),
            h("p", { class: "card__hint" }, NOTE_NEW_ONLY),
          ),
        ),
      );
    },
  };
}

// ---------------------------------------------------------------- preview
// Not part of the design: how the Car would read elsewhere in the app.

function preview(s: State, withName: boolean): HTMLElement {
  const car = withName ? `${s.name}: ${carSpec(s)}` : `Baterie ${carSpec(s)}`;
  return h(
    "div",
    { class: "proto-nastaveni__preview" },
    h("strong", {}, "PROTOTYP · jak se to ukáže jinde"),
    h("p", {}, h("em", {}, "Zápis, Doma v procentech: "), `${car} · změnit v Nastavení`),
    h(
      "p",
      {},
      h("em", {}, "Text sdílení výpisu: "),
      `Nabíjení${withName ? ` ${s.name}` : ""} prosinec 2026: Doma 600,00 Kč · Veřejně 364,80 Kč · Celkem 964,80 Kč`,
    ),
  );
}
