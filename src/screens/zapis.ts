import "./zapis/zapis.css";
import {
  currentMonth,
  formatCost,
  formatCzk,
  formatKwh,
  localDate,
  logPreview,
  logSession,
  logSessionInput,
  monthKwh,
  monthTotal,
  PRICE_NOT_SET,
  sessionCost,
  SESSION_MODES,
} from "../core/index.ts";
import { h } from "../app/dom.ts";
import { field } from "../app/field.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { showToast } from "../app/toast.ts";
import { carEditorPage } from "./auta/car-editor.ts";
import { ADD_CAR_OPTION, carSelect } from "./zapis/car-select.ts";
import { MODE_FIELDS, type ModeField } from "./session-modes.ts";
import { firstRunCard } from "./zapis/first-run.ts";
import { clearDraft, currentDraft, selectDraftCar, type ZapisDraft } from "./zapis/draft.ts";
import { prototypeVariant } from "../app/prototype-switcher.ts";
import { zapisPrototype } from "./zapis/prototype/zapis-prototype.ts";

export const zapisScreen: TabScreen = {
  tab: "zapis",
  label: "Zápis",
  render: (ctx) => {
    // PROTOTYPE (throwaway, never merge): `?variant=` on the dev server.
    const variant = prototypeVariant();
    if (variant) return zapisPrototype(ctx, variant);
    return h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Zápis"),
      monthLine(ctx),
      firstRunCard(ctx),
      logForm(ctx),
    );
  },
};

/** "Tento měsíc: X kWh · Y Kč" */
function monthLine(ctx: ScreenContext): HTMLElement {
  const { doc } = ctx.app;
  const month = currentMonth(ctx.app.context().now);
  return h(
    "p",
    { class: "zapis__month" },
    "Tento měsíc: ",
    h("strong", {}, `${formatKwh(monthKwh(doc, month))} · ${formatCzk(monthTotal(doc, month))}`),
  );
}

function logForm(ctx: ScreenContext): HTMLElement {
  const { doc } = ctx.app;
  const draft = currentDraft(doc, ctx.app.context().now);
  const priceSet = doc.settings.price !== null;

  const modeFields = h("div", { class: "zapis__mode-fields" });
  const preview = h("p", { class: "zapis__preview", "aria-live": "polite" });
  const error = h("p", { class: "field__error zapis__error", "aria-live": "polite" });
  const submit = h("button", { class: "button button--primary zapis__submit", type: "submit" }, "Zapsat nabíjení");

  const date = h("input", {
    class: "field__input",
    id: "zapis-date",
    type: "date",
    value: draft.date,
    max: localDate(ctx.app.context().now),
  });
  date.addEventListener("input", () => {
    draft.date = date.value;
    update();
  });

  const car = carSelect(doc.cars, draft.carId, "zapis-car", true);
  car.addEventListener("change", () => {
    if (car.value === ADD_CAR_OPTION) {
      car.value = draft.carId;
      ctx.nav.push(
        carEditorPage({
          onSaved(carId, pageCtx) {
            selectDraftCar(carId);
            pageCtx.nav.back();
          },
        }),
      );
      return;
    }
    draft.carId = car.value;
    update();
  });

  const note = h("input", {
    class: "field__input",
    id: "zapis-note",
    type: "text",
    autocomplete: "off",
    value: draft.note,
  });
  note.addEventListener("input", () => {
    draft.note = note.value;
  });

  const modeSwitch = h("div", { class: "mode-switch", role: "radiogroup", "aria-label": "Způsob zápisu" });
  for (const { mode, label } of SESSION_MODES) {
    const button = h("button", { class: "mode-switch__option", type: "button", role: "radio" }, label);
    button.addEventListener("click", () => {
      draft.mode = mode;
      renderMode();
      update();
    });
    modeSwitch.append(button);
  }

  function renderMode(): void {
    modeSwitch.querySelectorAll<HTMLButtonElement>(".mode-switch__option").forEach((button, index) => {
      button.setAttribute("aria-checked", String(SESSION_MODES[index]?.mode === draft.mode));
    });
    modeFields.replaceChildren(
      ...MODE_FIELDS[draft.mode].map(({ field, label, placeholder }) => numberField(draft, field, label, placeholder, update)),
    );
  }

  /** Shows the core's preview and whether the Session can be logged. */
  function update(): void {
    const result = logPreview(doc, draft, ctx.app.context());
    submit.disabled = !result.canLog;
    preview.textContent = result.text;
    error.textContent = result.error;
  }

  const form = h(
    "form",
    { class: "card zapis", novalidate: true },
    modeSwitch,
    h("div", { class: "zapis__row" }, field("zapis-date", "Datum", date), field("zapis-car", "Auto", car)),
    modeFields,
    field("zapis-note", "Poznámka", note),
    preview,
    error,
    submit,
    priceSet ? null : priceHint(ctx),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    const result = await ctx.app.apply(logSession, logSessionInput(draft));
    if (!result.ok) {
      submit.disabled = false;
      showToast(result.error, "error");
      return;
    }
    const logged = result.doc.sessions[result.doc.sessions.length - 1];
    if (logged) showToast(`Zapsáno: ${formatKwh(logged.kwh)} · ${formatCost(sessionCost(logged))}`);
    clearDraft(ctx.app.context().now);
    ctx.nav.refresh();
  });

  renderMode();
  update();
  return form;
}

function numberField(
  draft: ZapisDraft,
  name: ModeField,
  label: string,
  placeholder: string,
  onInput: () => void,
): HTMLElement {
  const id = `zapis-${name}`;
  const input = h("input", {
    class: "field__input",
    id,
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    placeholder,
    value: draft[name],
  });
  input.addEventListener("input", () => {
    draft[name] = input.value;
    onInput();
  });
  return field(id, label, input);
}

/** Shown instead of a usable button while the price isn't set. */
function priceHint(ctx: ScreenContext): HTMLElement {
  const link = h("button", { class: "zapis__link", type: "button" }, PRICE_NOT_SET);
  link.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h("p", { class: "card__hint zapis__price-hint" }, link);
}
