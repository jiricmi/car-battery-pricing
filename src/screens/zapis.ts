import "./zapis/zapis.css";
import {
  bandCards,
  currentMonth,
  formatCost,
  formatKwh,
  formatUpTo2Decimals,
  idleField,
  localDate,
  loggedToast,
  logPreview,
  logSession,
  logSessionInput,
  monthSums,
  RECEIPT_FIELDS,
  takeOffered,
  withReceiptDraftEdit,
  type LogDraft,
  type ReceiptField,
} from "../core/index.ts";
import { setActionColour } from "../app/action-colour.ts";
import { button } from "../app/button.ts";
import { h } from "../app/dom.ts";
import { field, largeField, setInvalid } from "../app/field.ts";
import type { ScreenContext, TabScreen } from "../app/screen.ts";
import { showToast } from "../app/toast.ts";
import { bandCardsView } from "./band-cards.ts";
import { idleFieldView } from "./idle-field.ts";
import { besideKwh, publicDetailsView } from "./public-details.ts";
import { MODE_FIELDS, PUBLIC_FIELDS, type ModeField, type PublicField } from "./session-modes.ts";
import { sessionDisplay } from "./session-display.ts";
import { sessionSwitches } from "./session-switches.ts";
import { firstRunCard } from "./zapis/first-run.ts";
import { clearDraft, currentDraft, setDraft, type ZapisDraft } from "./zapis/draft.ts";
import { dropReceipt, fillWaitingReceipt, onReceiptChange } from "./zapis/receipt-reading.ts";
import { receiptNoteView, receiptSection, type ReceiptNoteView } from "./zapis/receipt-section.ts";

export const zapisScreen: TabScreen = {
  tab: "zapis",
  label: "Zápis",
  icon: "zap",
  render: (ctx) =>
    h(
      "section",
      { class: "screen" },
      h("div", { class: "zapis__heading" }, h("h1", {}, "Zápis"), monthLine(ctx)),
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
    h("strong", {}, h("span", {}, formatKwh(sums.kwh)), " · ", h("span", {}, formatCost(sums.total))),
  );
}

function logForm(ctx: ScreenContext): HTMLElement {
  const { doc } = ctx.app;
  // Read anew each time: every edit and a Receipt read replace it.
  const draft = (): ZapisDraft => currentDraft(ctx.app.context().now);
  let logging = false;

  /** Every change the user makes goes through here, so the field's Receipt note goes too. */
  const edit = (change: Partial<LogDraft>): void => {
    setDraft(withReceiptDraftEdit(draft(), change));
    // Another Place clears the Operator and Rated power filled in from the old one's history.
    publicDetails.show(draft().details);
    update();
  };

  const receipt = receiptSection(ctx.app);
  const noteView = (name: ReceiptField) =>
    receiptNoteView(name, () => {
      setDraft(takeOffered(doc, draft(), name));
      showValues();
      update();
    });
  const notes = Object.fromEntries(RECEIPT_FIELDS.map((name) => [name, noteView(name)])) as Record<ReceiptField, ReceiptNoteView>;

  // The active kind's part of the form.
  const fields = h("div", { class: "zapis__fields" });
  const modeFields = h("div", { class: "zapis__row" });
  // Kept in the draft while on Doma, cleared with the other inputs after logging.
  const publicDetails = publicDetailsView({
    idPrefix: "zapis",
    doc,
    details: draft().details,
    onChange: (details) => edit({ details }),
    notes,
  });
  const cards = bandCardsView({
    onPick: (band) => {
      edit({ band });
      showValues();
    },
    onDuration: (duration) => edit({ details: { ...draft().details, duration } }),
  });
  const idle = idleFieldView("zapis", (typed) => edit({ idle: typed }));
  const batteryLine = batteryInfo(ctx);
  const submit = button("Zapsat nabíjení", "primary");
  submit.type = "submit";

  const date = h("input", {
    class: "field__input",
    id: "zapis-date",
    type: "date",
    value: draft().date,
    max: localDate(ctx.app.context().now),
    "aria-describedby": notes.date.id,
  });
  date.addEventListener("input", () => edit({ date: date.value }));

  const note = h("input", {
    class: "field__input",
    id: "zapis-note",
    type: "text",
    autocomplete: "off",
    value: draft().note,
  });
  note.addEventListener("input", () => edit({ note: note.value }));
  const dateField = field("zapis-date", "Datum", date, notes.date.element);
  const noteField = field("zapis-note", "Poznámka", note);

  /** The active Home mode's inputs. */
  let homeInputs: { name: ModeField; input: HTMLInputElement }[] = [];
  const homeField = ({ field: name, label, placeholder }: NumberFieldSpec<ModeField>): HTMLElement => {
    const input = numberInput({ field: name, placeholder }, draft()[name]);
    input.addEventListener("input", () => edit({ [name]: input.value }));
    homeInputs.push({ name, input });
    return largeField(input.id, label, input);
  };

  const publicInputs = PUBLIC_FIELDS.map((spec) => {
    const input = numberInput(spec, draft()[spec.field], notes[spec.field].id);
    input.addEventListener("input", () => edit({ [spec.field]: input.value }));
    return { name: spec.field, input, element: numberField(spec, input, notes[spec.field].element) };
  });

  const switches = sessionSwitches(
    (kind) => {
      edit({ kind });
      fillWaitingReceipt(ctx.app);
      renderKind();
      showValues();
      update();
    },
    (mode) => {
      edit({ mode });
      renderMode();
      update();
    },
  );
  const display = sessionDisplay({
    kindSwitch: switches.kindSwitch,
    onSetPrice: () => ctx.nav.selectTab("nastaveni"),
  });

  /** Shows the active kind's fields, each kind's typed values kept. */
  function renderKind(): void {
    const { kind } = draft();
    setActionColour(kind);
    fields.replaceChildren(
      ...(kind === "home"
        ? [modeFields, h("div", { class: "zapis__row" }, dateField, noteField), batteryLine]
        : [receipt.element, dateField, publicDetails.element, ...publicInputs.flatMap(publicField), noteField]),
    );
    renderMode();
  }

  /** The kWh with Doba next to it, then what the amount is worked out from. */
  function publicField({ name, element }: (typeof publicInputs)[number]): HTMLElement[] {
    return name === "publicKwh" ? [besideKwh(element, publicDetails.duration), cards.element, idle.element] : [element];
  }

  /** Shows the active Home mode's inputs. */
  function renderMode(): void {
    const { kind, mode } = draft();
    switches.show(kind, mode);
    homeInputs = [];
    modeFields.replaceChildren(...MODE_FIELDS[mode].map(homeField));
    batteryLine.hidden = mode !== "pct";
  }

  /** Shows the values a Receipt may have changed; the inputs it didn't aren't touched. */
  function showValues(): void {
    const current = draft();
    setValue(date, current.date);
    for (const { name, input } of publicInputs) setValue(input, current[name]);
    publicDetails.show(current.details);
  }

  /** Shows the Receipt notes, the core's preview and whether the Session can be logged. */
  function update(): void {
    const current = draft();
    for (const name of RECEIPT_FIELDS) notes[name].show(current.receiptNotes[name]);
    // The date is on Doma too, the Receipt isn't.
    if (current.kind === "home") notes.date.show(undefined);
    receipt.show(Object.keys(current.receiptNotes).length > 0);
    const result = logPreview(doc, current, ctx.app.context());
    submit.disabled = logging || !result.canLog;
    cards.show(bandCards(doc, current), result.problem);
    idle.show(idleField(doc, current), current.idle ?? "", result.invalid.includes("idle"));
    display.show(current.kind, result);
    publicDetails.showInvalid(result.invalid);
    setInvalid(date, result.invalid.includes("date"));
    for (const { name, input } of [...homeInputs, ...publicInputs]) setInvalid(input, result.invalid.includes(name));
  }

  const form = h("form", { class: "zapis__form", novalidate: true }, display.element, switches.modeSwitch, fields, submit);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    logging = true;
    submit.disabled = true;
    const { kind } = draft();
    const result = await ctx.app.apply(logSession, logSessionInput(draft()));
    logging = false;
    if (!result.ok) {
      update();
      showToast(result.error, "error");
      return;
    }
    const logged = result.doc.sessions[result.doc.sessions.length - 1];
    if (logged) showToast(loggedToast(logged));
    // A Receipt still being read is most likely the one just logged by hand.
    if (kind === "public") dropReceipt();
    clearDraft(ctx.app.context().now);
    ctx.nav.refresh();
  });

  onReceiptChange(() => {
    showValues();
    update();
  });
  renderKind();
  update();
  return form;
}

type NumberFieldSpec<Name> = { field: Name; label: string; placeholder: string; hint?: string };

function numberInput(
  { field: name, placeholder }: Pick<NumberFieldSpec<ModeField | PublicField>, "field" | "placeholder">,
  value: string,
  describedBy?: string,
): HTMLInputElement {
  return h("input", {
    class: "field__input",
    id: `zapis-${name}`,
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    placeholder,
    value,
    "aria-describedby": describedBy,
  });
}

function numberField(
  { label, hint }: NumberFieldSpec<PublicField>,
  input: HTMLInputElement,
  note: HTMLElement,
): HTMLElement {
  return largeField(input.id, label, input, note, hint ? h("p", { class: "field__hint" }, hint) : null);
}

/** Leaves an input that already shows `value` alone, so typing in it goes on undisturbed. */
function setValue(input: HTMLInputElement, value: string): void {
  if (input.value !== value) input.value = value;
}

/** pct mode only: "Baterie 77 kWh, ztráty 12 % · Změnit" ("Změnit" → Nastavení). */
function batteryInfo(ctx: ScreenContext): HTMLElement {
  const { cap, loss } = ctx.app.doc.settings.battery;
  const change = button("Změnit", "link");
  change.addEventListener("click", () => ctx.nav.selectTab("nastaveni"));
  return h(
    "p",
    { class: "hint" },
    `Baterie ${formatUpTo2Decimals(cap)} kWh, ztráty ${formatUpTo2Decimals(loss)} % · `,
    change,
  );
}
