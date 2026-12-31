// Full-screen Session editor (docs/spec.md §5.3), opened from the month
// detail. The back arrow and Android back discard the draft; "Uložit"
// saves it, "Smazat nabíjení" deletes the Session. The form is the one of
// Zápis without the Receipt; the pinned display shows the new cost against
// the one before, the dock what saving does to the Session's month(s).
import "./session-editor.css";
import {
  bandCards,
  deleteSession,
  draftNotes,
  editedPublicSession,
  editedToast,
  editPreview,
  editSession,
  editSessionInput,
  estimateCalculation,
  formatCostChange,
  formatMonthTitle,
  idleField,
  localDate,
  previousCostText,
  SESSION_KINDS,
  sessionEditDraft,
  sessionEditImpact,
  withDraftEdit,
  withDraftField,
  withDraftKind,
  withDraftMode,
  type MonthImpact,
  type SessionEditDraft,
} from "../../core/index.ts";
import { setActionColour } from "../../app/action-colour.ts";
import { button } from "../../app/button.ts";
import { dock } from "../../app/dock.ts";
import { h, unbroken } from "../../app/dom.ts";
import { errorLine } from "../../app/error-line.ts";
import { field, largeField, setInvalid } from "../../app/field.ts";
import { pageHeader } from "../../app/page-header.ts";
import { panel } from "../../app/panel.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { section } from "../../app/section.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { bandCardsView } from "../band-cards.ts";
import { idleFieldView } from "../idle-field.ts";
import { besideKwh, publicDetailsView } from "../public-details.ts";
import { sessionDisplay } from "../session-display.ts";
import { MODE_FIELDS, PUBLIC_FIELDS, type ModeField, type PublicField } from "../session-modes.ts";
import { sessionSwitches } from "../session-switches.ts";

type SnapshotField = "price" | "cap" | "loss";
type TextField = ModeField | PublicField | SnapshotField | "note";

export function sessionEditorPage(sessionId: string): Page {
  // The draft lives as long as the page, so re-renders keep what is typed.
  let draft: SessionEditDraft | null = null;

  return {
    render(ctx) {
      draft ??= sessionEditDraft(ctx.app.doc, sessionId);
      if (!draft) {
        return h(
          "section",
          {},
          pageHeader(ctx, "Nabíjení"),
          h("p", { class: "screen screen__empty" }, "Nabíjení už neexistuje."),
        );
      }
      return editor(ctx, draft, (next) => (draft = next));
    },
  };
}

function editor(ctx: ScreenContext, initial: SessionEditDraft, store: (draft: SessionEditDraft) => void): HTMLElement {
  const { doc } = ctx.app;
  let draft = initial;
  /** Every change goes through here; shows also what changed by something else than typing it. */
  const set = (next: SessionEditDraft): void => {
    draft = next;
    store(next);
    showValues();
    update();
  };

  const textInput = (name: TextField, placeholder: string, describedBy?: string): HTMLInputElement => {
    const input = h("input", {
      class: "field__input",
      id: `session-${name}`,
      type: "text",
      inputmode: name === "note" ? undefined : "decimal",
      autocomplete: "off",
      placeholder,
      value: draft[name],
      "aria-describedby": describedBy,
    });
    input.addEventListener("input", () => set(withDraftField(draft, name, input.value)));
    return input;
  };

  const switches = sessionSwitches(
    (kind) => {
      draft = withDraftKind(doc, draft, kind);
      renderKind();
      set(draft);
    },
    (mode) => {
      draft = withDraftMode(doc, draft, mode);
      renderMode();
      set(draft);
    },
  );
  const display = sessionDisplay({ kindSwitch: switches.kindSwitch });

  const date = h("input", {
    class: "field__input",
    id: "session-date",
    type: "date",
    value: draft.date,
    max: localDate(ctx.app.context().now),
  });
  date.addEventListener("input", () => set(withDraftEdit(draft, { date: date.value })));
  const dateField = field("session-date", "Datum", date);
  const noteField = field("session-note", "Poznámka", textInput("note", ""));

  // Home: the active mode's inputs and "Platilo při zápisu".
  let modeInputs: { name: ModeField; input: HTMLInputElement }[] = [];
  const modeFields = h("div", { class: "session-editor__row" });
  const snapshotNote = h("p", { class: "field__hint", id: "session-snapshot-note" });
  const snapshotInput = (name: SnapshotField, placeholder: string) => ({ name, input: textInput(name, placeholder, snapshotNote.id) });
  const price = snapshotInput("price", "např. 4,03");
  const cap = snapshotInput("cap", "např. 77");
  const loss = snapshotInput("loss", "např. 12");
  const capLossFields = h(
    "div",
    { class: "session-editor__row" },
    field(cap.input.id, "Kapacita baterie (kWh)", cap.input),
    field(loss.input.id, "Ztráty při nabíjení (%)", loss.input),
  );
  // The note is about all of them, or names those it is about.
  const snapshot = section(
    "Platilo při zápisu",
    h(
      "div",
      { class: "session-editor__noted" },
      h("div", { class: "stack" }, field(price.input.id, "Cena (Kč/kWh)", price.input), capLossFields),
      snapshotNote,
    ),
  );

  // Public. Kept in the draft while switched to Home; saved as Home it is dropped.
  const details = publicDetailsView({
    idPrefix: "session",
    // Operators and Places ordered by use in all Sessions, the edited one included as stored.
    doc,
    details: draft.details,
    onChange: (changed) => set(withDraftEdit(draft, { details: changed })),
  });
  const cards = bandCardsView({
    onPick: (band) => set(withDraftEdit(draft, { band })),
    onDuration: (duration) => set(withDraftEdit(draft, { details: { ...draft.details, duration } })),
  });
  const idle = idleFieldView("session", (typed) => set(withDraftField(draft, "idle", typed)));
  const isEstimate = editedPublicSession(doc, draft)?.estimate === true;
  const kwhNote = h("p", { class: "field__hint", id: "session-publicKwh-hint" });
  const amountHint = h("p", { class: "field__hint", id: "session-amount-hint" });
  const publicInputs = PUBLIC_FIELDS.map(({ field: name, label, placeholder, hint = "" }) => {
    const note = name === "publicKwh" ? kwhNote : amountHint;
    if (name === "amount") note.textContent = isEstimate ? `Nahradí odhad i s prostojem. ${hint}` : hint;
    const input = textInput(name, placeholder, note.id);
    return { name, input, element: largeField(input.id, name === "amount" && isEstimate ? "Částka z faktury (Kč)" : label, input, note) };
  });

  // An Estimate: how it is worked out, and confirming it.
  const calculation = h("div", { class: "session-editor__noted", "aria-live": "polite" });
  const confirmButton = button("Odhad sedí");
  confirmButton.setAttribute("aria-describedby", "session-confirm-hint");
  confirmButton.addEventListener("click", () => set(withDraftEdit(draft, { confirmed: !draft.confirmed })));
  const confirmHint = h("p", { class: "field__hint", id: "session-confirm-hint" });
  const estimatePanel = panel({}, calculation, h("div", { class: "field" }, confirmButton, confirmHint));
  estimatePanel.hidden = !isEstimate;

  const fields = h("div", { class: "session-editor__fields" });
  const impactList = h("div", { class: "session-editor__impact", "aria-live": "polite" });
  const error = errorLine();
  // The display already says it.
  error.element.removeAttribute("aria-live");
  const save = button("Uložit", "primary");

  /** Shows the active kind's fields, in the order of Zápis. */
  function renderKind(): void {
    const home = draft.kind === "home";
    setActionColour(draft.kind);
    snapshot.hidden = !home;
    fields.replaceChildren(
      ...(home
        ? [modeFields, h("div", { class: "session-editor__row" }, dateField, noteField)]
        : [dateField, details.element, ...publicInputs.flatMap(publicField), noteField]),
    );
    renderMode();
  }

  /** The kWh with Doba next to it, then what the amount is worked out from. */
  function publicField({ name, element }: (typeof publicInputs)[number]): HTMLElement[] {
    return name === "publicKwh" ? [besideKwh(element, details.duration), cards.element, estimatePanel, idle.element] : [element];
  }

  /** Shows the active Home mode's inputs, in pct mode with the capacity and losses. */
  function renderMode(): void {
    switches.show(draft.kind, draft.mode);
    modeInputs = MODE_FIELDS[draft.mode].map(({ field: name, placeholder }) => ({ name, input: textInput(name, placeholder) }));
    modeFields.replaceChildren(...MODE_FIELDS[draft.mode].map(({ label }, index) => largeField(modeInputs[index]!.input.id, label, modeInputs[index]!.input)));
    capLossFields.hidden = draft.mode !== "pct";
  }

  /** Puts the draft into the inputs; those that already show it aren't touched. */
  function showValues(): void {
    for (const { name, input } of [...publicInputs, price, cap, loss]) if (input.value !== draft[name]) input.value = draft[name];
    details.show(draft.details);
  }

  /** Shows the notes, the core's preview, the impact and whether the draft can be saved. */
  function update(): void {
    const notes = draftNotes(draft);
    kwhNote.textContent = notes.publicKwh ?? "";
    snapshotNote.textContent = notes.snapshot ?? "";

    const preview = editPreview(doc, draft, ctx.app.context());
    const { invalid } = preview;
    cards.show(bandCards(doc, draft), preview.problem);
    idle.show(idleField(doc, draft), draft.idle ?? "", invalid.includes("idle"));
    details.showInvalid(invalid);
    setInvalid(date, invalid.includes("date"));
    for (const { name, input } of [...modeInputs, ...publicInputs, price, cap, loss]) setInvalid(input, invalid.includes(name));

    const worked = estimateCalculation(doc, draft);
    calculation.replaceChildren(
      ...(worked ? [h("strong", {}, unbroken(worked.text)), h("p", { class: "field__hint" }, worked.source)] : []),
    );
    calculation.hidden = worked === null;
    confirmButton.disabled = worked === null;
    confirmButton.setAttribute("aria-pressed", String(draft.confirmed === true));
    confirmHint.textContent = draft.confirmed
      ? "Po uložení už částka nebude označená jako odhad."
      : "Potvrďte, když je na faktuře stejná částka.";

    const impact = sessionEditImpact(doc, editSessionInput(draft), ctx.app.context());
    display.show(draft.kind, preview, previousCostText(impact, draft.kind));
    error.show(impact.ok ? "" : unbroken(impact.error));
    impactList.hidden = !impact.ok;
    impactList.replaceChildren(...(impact.ok ? impact.months.map(monthImpact) : []));
    save.disabled = !impact.ok;
  }

  save.addEventListener("click", async () => {
    const impact = sessionEditImpact(doc, editSessionInput(draft), ctx.app.context());
    if (!impact.ok) return;
    save.disabled = true;
    const result = await ctx.app.apply(editSession, editSessionInput(draft));
    if (!result.ok) {
      save.disabled = false;
      showToast(result.error, "error");
      return;
    }
    showToast(editedToast(impact.months));
    ctx.nav.back();
  });

  const remove = twoStepButton({
    label: "Smazat nabíjení",
    onConfirm: async () => {
      const result = await ctx.app.apply(deleteSession, { id: draft.id });
      if (!result.ok) {
        showToast(result.error, "error");
        return;
      }
      showToast("Nabíjení smazáno");
      ctx.nav.back();
    },
  });

  renderKind();
  update();

  return h(
    "section",
    { class: "session-editor" },
    pageHeader(ctx, "Nabíjení"),
    h("div", { class: "screen" }, display.element, switches.modeSwitch, fields, snapshot, remove),
    dock(impactList, error.element, save),
  );
}

/** A month's name and its sums: "Doma 600,00 → 391,49 Kč", "Celkem 964,80 → 1 251,24 Kč". */
function monthImpact({ month, kinds, total }: MonthImpact): HTMLElement {
  const sum = (label: string, change: MonthImpact["total"], modifier = ""): HTMLElement =>
    h("div", { class: `session-editor__sum${modifier}` }, h("dt", {}, label), h("dd", {}, unbroken(formatCostChange(change))));
  return h(
    "div",
    {},
    h("p", { class: "session-editor__month" }, formatMonthTitle(month)),
    h(
      "dl",
      {},
      ...SESSION_KINDS.flatMap(({ kind, label }) => kinds.filter((change) => change.kind === kind).map((change) => sum(label, change))),
      sum("Celkem", total, " session-editor__sum--total"),
    ),
  );
}
