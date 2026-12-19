// PROTOTYPE (throwaway, never merge): form pieces the Zápis variants compose.
import { localDate, PRICE_NOT_SET, SESSION_MODES, formatUpTo2Decimals } from "../../../core/index.ts";
import { h } from "../../../app/dom.ts";
import { field } from "../../../app/field.ts";
import type { ScreenContext } from "../../../app/screen.ts";
import { showToast } from "../../../app/toast.ts";
import { MODE_FIELDS } from "../../session-modes.ts";
import { logDraft, preview, type Kind, type ProtoDraft, type ProtoSession, type ProtoState } from "./state.ts";

export const KIND_LABEL: Record<Kind, string> = { home: "Doma", public: "Veřejně" };

/** A segmented radio group like the existing mode switch. */
export function segmented<T extends string>(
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
    const button = h(
      "button",
      { class: "mode-switch__option", type: "button", role: "radio", "aria-checked": String(option.value === current) },
      option.label,
    );
    button.addEventListener("click", () => onPick(option.value));
    group.append(button);
  }
  return group;
}

export function kindSwitch(s: ProtoState, rerender: () => void, extraClass = ""): HTMLElement {
  return segmented(
    "Druh nabíjení",
    [
      { value: "home", label: "Doma" },
      { value: "public", label: "Veřejně" },
    ],
    s.draft.kind,
    (kind) => {
      s.draft.kind = kind;
      rerender();
    },
    extraClass,
  );
}

export function modeSwitch(s: ProtoState, rerender: () => void): HTMLElement {
  return segmented(
    "Způsob zápisu",
    SESSION_MODES.map(({ mode, label }) => ({ value: mode, label })),
    s.draft.mode,
    (mode) => {
      s.draft.mode = mode;
      rerender();
    },
  );
}

type TextKey = "p1" | "p2" | "kwh" | "start" | "end" | "pubKwh" | "pubAmount" | "note";

function textInput(d: ProtoDraft, key: TextKey, label: string, placeholder: string, onInput: () => void, decimal = true): HTMLElement {
  const id = `proto-${key}`;
  const input = h("input", {
    class: "field__input",
    id,
    type: "text",
    inputmode: decimal ? "decimal" : undefined,
    autocomplete: "off",
    placeholder,
    value: d[key],
  });
  input.addEventListener("input", () => {
    d[key] = input.value;
    onInput();
  });
  return field(id, label, input);
}

export function homeFields(s: ProtoState, onInput: () => void): HTMLElement {
  return h(
    "div",
    { class: "zapis__mode-fields" },
    ...MODE_FIELDS[s.draft.mode].map(({ field: key, label, placeholder }) => textInput(s.draft, key, label, placeholder, onInput)),
  );
}

export function publicFields(s: ProtoState, onInput: () => void): HTMLElement {
  return h(
    "div",
    { class: "zapis__mode-fields" },
    textInput(s.draft, "pubKwh", "Nabito (kWh)", "např. 40,5", onInput),
    textInput(s.draft, "pubAmount", "Zaplaceno (Kč)", "např. 380 (0 = zdarma)", onInput),
  );
}

export function dateField(s: ProtoState, ctx: ScreenContext, onInput: () => void): HTMLElement {
  const input = h("input", {
    class: "field__input",
    id: "proto-date",
    type: "date",
    value: s.draft.date,
    max: localDate(ctx.app.context().now),
  });
  input.addEventListener("input", () => {
    s.draft.date = input.value;
    onInput();
  });
  return field("proto-date", "Datum", input);
}

export function noteField(s: ProtoState, placeholder = ""): HTMLElement {
  return textInput(s.draft, "note", "Poznámka", placeholder, () => {}, false);
}

/** Small line under pct mode: which Car's capacity/losses apply; tap → Nastavení. */
export function carHint(s: ProtoState, ctx: ScreenContext): HTMLElement {
  const link = h("button", { class: "zapis__link", type: "button" }, "změnit v Nastavení");
  link.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h(
    "p",
    { class: "card__hint", style: "margin:-4px 0 12px" },
    `${s.car.name}: ${formatUpTo2Decimals(s.car.cap)} kWh, ztráty ${formatUpTo2Decimals(s.car.loss)} % · `,
    link,
  );
}

export function priceHint(ctx: ScreenContext, text: string = PRICE_NOT_SET): HTMLElement {
  const link = h("button", { class: "zapis__link", type: "button" }, text);
  link.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h("p", { class: "card__hint zapis__price-hint" }, link);
}

/**
 * Preview, error, submit button. Calls `toast(logged)` for the message and
 * `after()` once logged in memory.
 */
export function submitBlock(
  s: ProtoState,
  ctx: ScreenContext,
  label: string,
  toast: (logged: ProtoSession) => string,
  after: () => void,
): { element: HTMLElement; update: () => void } {
  const previewLine = h("p", { class: "zapis__preview", "aria-live": "polite" });
  const error = h("p", { class: "field__error zapis__error", "aria-live": "polite" });
  const submit = h("button", { class: "button button--primary zapis__submit", type: "button" }, label);
  const update = (): void => {
    const p = preview(s);
    previewLine.textContent = p.text;
    error.textContent = p.error;
    submit.disabled = !p.canLog;
  };
  submit.addEventListener("click", () => {
    const logged = logDraft(s, ctx.app.context().now);
    if (!logged) return;
    showToast(toast(logged));
    after();
  });
  update();
  return { element: h("div", {}, previewLine, error, submit), update };
}
