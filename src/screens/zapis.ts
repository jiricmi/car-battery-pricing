import "./zapis/zapis.css";
import {
  currentMonth,
  formatCost,
  formatKwh,
  formatUpTo2Decimals,
  localDate,
  loggedToast,
  logPreview,
  logSession,
  logSessionInput,
  monthSums,
  PRICE_NOT_SET,
} from "../core/index.ts";
import { h } from "../app/dom.ts";
import { field } from "../app/field.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { showToast } from "../app/toast.ts";
import { publicDetailsView } from "./public-details.ts";
import { MODE_FIELDS, PUBLIC_FIELDS, type ModeField, type PublicField } from "./session-modes.ts";
import { sessionSwitches } from "./session-switches.ts";
import { firstRunCard } from "./zapis/first-run.ts";
// PROTOTYPE (#114, throwaway).
import { receiptPrototype, resetReceiptPrototype } from "./zapis/prototype/receipt-flow.ts";
import { clearDraft, currentDraft, type ZapisDraft } from "./zapis/draft.ts";

export const zapisScreen: TabScreen = {
  tab: "zapis",
  label: "Zápis",
  render: (ctx) =>
    h(
      "section",
      { class: "screen" },
      h("h1", { class: "screen__title" }, "Zápis"),
      monthLine(ctx),
      firstRunCard(ctx),
      logForm(ctx),
    ),
};

/** "Tento měsíc: X kWh · Y Kč" */
function monthLine(ctx: ScreenContext): HTMLElement {
  const { doc } = ctx.app;
  const sums = monthSums(doc, currentMonth(ctx.app.context().now));
  return h(
    "p",
    { class: "zapis__month" },
    "Tento měsíc: ",
    h("strong", {}, `${formatKwh(sums.kwh)} · ${formatCost(sums.total)}`),
  );
}

function logForm(ctx: ScreenContext): HTMLElement {
  const { doc } = ctx.app;
  const draft = currentDraft(ctx.app.context().now);
  const proto = import.meta.env.DEV ? receiptPrototype(ctx, draft) : null;
  const priceSet = doc.settings.price !== null;

  const kindFields = h("div", { class: "zapis__mode-fields" });
  // Kept in the draft while on Doma, cleared with the other inputs after logging.
  const publicDetails = publicDetailsView({
    idPrefix: "zapis",
    doc,
    details: draft.details,
    onChange: (details) => {
      draft.details = details;
      update();
    },
  });
  const batteryLine = batteryInfo(ctx);
  const preview = h("p", { class: "zapis__preview", "aria-live": "polite" });
  const error = h("p", { class: "field__error zapis__error", "aria-live": "polite" });
  const submit = h("button", { class: "button button--primary zapis__submit", type: "submit" }, "Zapsat nabíjení");
  const missingPrice = priceSet ? null : priceHint(ctx);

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

  const switches = sessionSwitches(
    (kind) => {
      draft.kind = kind;
      renderKind();
      update();
    },
    (mode) => {
      draft.mode = mode;
      renderKind();
      update();
    },
  );

  /** Shows the active kind's inputs (for Home the active mode's), each kind's typed values kept. */
  function renderKind(): void {
    const home = draft.kind === "home";
    switches.show(draft.kind, draft.mode);
    kindFields.replaceChildren(
      ...(home
        ? MODE_FIELDS[draft.mode].map((spec) => numberField(draft, spec, update))
        : PUBLIC_FIELDS.map((spec) => numberField(draft, spec, update))),
    );
    publicDetails.hidden = home;
    if (proto) proto.top.hidden = home;
    proto?.decorate(form);
    batteryLine.hidden = !home || draft.mode !== "pct";
    if (missingPrice) missingPrice.hidden = !home;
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
    switches.kindSwitch,
    switches.modeSwitch,
    proto?.top,
    field("zapis-date", "Datum", date),
    kindFields,
    publicDetails,
    batteryLine,
    field("zapis-note", "Poznámka", note),
    preview,
    error,
    submit,
    missingPrice,
    proto?.bar,
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (proto) {
      showToast("PROTOTYP: nic se neuložilo");
      resetReceiptPrototype();
      clearDraft(ctx.app.context().now);
      ctx.nav.refresh();
      return;
    }
    submit.disabled = true;
    const result = await ctx.app.apply(logSession, logSessionInput(draft));
    if (!result.ok) {
      submit.disabled = false;
      showToast(result.error, "error");
      return;
    }
    const logged = result.doc.sessions[result.doc.sessions.length - 1];
    if (logged) showToast(loggedToast(logged));
    clearDraft(ctx.app.context().now);
    ctx.nav.refresh();
  });

  renderKind();
  update();
  return form;
}

function numberField(
  draft: ZapisDraft,
  { field: name, label, placeholder, hint }: { field: ModeField | PublicField; label: string; placeholder: string; hint?: string },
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
  return field(id, label, input, hint ? h("p", { class: "field__hint" }, hint) : null);
}

/** pct mode only: "Baterie 77 kWh, ztráty 12 % · Změnit" ("Změnit" → Nastavení). */
function batteryInfo(ctx: ScreenContext): HTMLElement {
  const { cap, loss } = ctx.app.doc.settings.battery;
  const change = h("button", { class: "zapis__link", type: "button" }, "Změnit");
  change.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h(
    "p",
    { class: "card__hint zapis__battery" },
    `Baterie ${formatUpTo2Decimals(cap)} kWh, ztráty ${formatUpTo2Decimals(loss)} % · `,
    change,
  );
}

/** Shown on Doma instead of a usable button while the price isn't set; Veřejně logs without it. */
function priceHint(ctx: ScreenContext): HTMLElement {
  const link = h("button", { class: "zapis__link", type: "button" }, PRICE_NOT_SET);
  link.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h("p", { class: "card__hint zapis__price-hint" }, link);
}
