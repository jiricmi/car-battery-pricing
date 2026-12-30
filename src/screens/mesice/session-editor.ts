// Full-screen Session editor (docs/spec.md §5.3), opened from the month
// detail. The back arrow and Android back discard the draft; "Uložit"
// saves it, "Smazat nabíjení" deletes the Session. The Doma / Veřejně
// switch changes the Session's kind; the sticky panel shows live what
// saving would do to the Session cost and its month(s).
import "./session-editor.css";
import {
  deleteSession,
  draftNotes,
  editSession,
  editSessionInput,
  formatMonthTitle,
  localDate,
  sessionEditDraft,
  sessionEditImpact,
  withDraftField,
  withDraftKind,
  withDraftMode,
  type SessionEditDraft,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { field } from "../../app/field.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { besideKwh, publicDetailsView } from "../public-details.ts";
import { MODE_FIELDS, PUBLIC_FIELDS, type ModeField, type PublicField } from "../session-modes.ts";
import { sessionSwitches } from "../session-switches.ts";

type TextField = ModeField | PublicField | "price" | "cap" | "loss" | "note";

export function sessionEditorPage(sessionId: string): Page {
  // The draft lives as long as the page, so re-renders keep what is typed.
  let draft: SessionEditDraft | null = null;

  return {
    render(ctx) {
      draft ??= sessionEditDraft(ctx.app.doc, sessionId);
      if (!draft) {
        return h(
          "section",
          { class: "session-editor" },
          pageHeader(ctx, "Nabíjení"),
          h("p", { class: "screen screen__empty" }, "Nabíjení už neexistuje."),
        );
      }
      return editor(ctx, draft, (next) => (draft = next));
    },
  };
}

function editor(ctx: ScreenContext, initial: SessionEditDraft, store: (draft: SessionEditDraft) => void): HTMLElement {
  let draft = initial;
  const set = (next: SessionEditDraft): void => {
    draft = next;
    store(next);
  };

  const save = h("button", { class: "button button--primary", type: "button" }, "Uložit");
  const modeFields = h("div", { class: "session-editor__fields" });
  // Kept in the draft while switched to Home; saved as Home they are dropped.
  const { element: publicDetails, duration } = publicDetailsView({
    idPrefix: "session",
    // Operators and Places ordered by use in all Sessions, the edited one included as stored.
    doc: ctx.app.doc,
    details: draft.details,
    onChange: (details) => {
      set({ ...draft, details });
      update();
    },
  });
  const snapshotFields = h("div", { class: "session-editor__fields" });
  const snapshotNote = h("p", { class: "card__hint" });
  const publicKwhNote = h("p", { class: "field__hint" });
  const snapshotCard = h("div", { class: "card" }, h("h2", { class: "card__title" }, "Platilo při zápisu"), snapshotFields, snapshotNote);
  const error = h("p", { class: "field__error session-editor__error", "aria-live": "polite" });
  const panel = h("div", { class: "session-editor__panel", "aria-live": "polite" });

  const date = h("input", {
    class: "field__input",
    id: "session-date",
    type: "date",
    value: draft.date,
    max: localDate(ctx.app.context().now),
  });
  date.addEventListener("input", () => {
    set({ ...draft, date: date.value });
    update();
  });

  const switches = sessionSwitches(
    (kind) => {
      set(withDraftKind(ctx.app.doc, draft, kind));
      renderKind();
      update();
    },
    (mode) => {
      set(withDraftMode(ctx.app.doc, draft, mode));
      renderKind();
      update();
    },
  );

  const textInput = (name: TextField, label: string, placeholder: string, decimal = true, ...extra: (Node | null)[]): HTMLElement => {
    const id = `session-${name}`;
    const input = h("input", {
      class: "field__input",
      id,
      type: "text",
      inputmode: decimal ? "decimal" : undefined,
      autocomplete: "off",
      placeholder,
      value: draft[name],
    });
    input.addEventListener("input", () => {
      set(withDraftField(draft, name, input.value));
      update();
    });
    return field(id, label, input, ...extra);
  };

  /**
   * The kind's fields: Home the mode switch, the active mode's inputs and
   * card 2 (price, plus capacity and losses in pct); Public kWh and amount.
   */
  function renderKind(): void {
    const edited = ctx.app.doc.sessions.find((session) => session.id === draft.id);
    const estimate = edited?.kind === "public" && edited.estimate;
    const home = draft.kind === "home";
    switches.show(draft.kind, draft.mode);
    snapshotCard.hidden = !home;
    publicDetails.hidden = home;
    modeFields.replaceChildren(
      ...(home
        ? MODE_FIELDS[draft.mode].map(({ field: name, label, placeholder }) => textInput(name, label, placeholder))
        : PUBLIC_FIELDS.map(({ field: name, label, placeholder, hint }) => {
            const input = textInput(
              name,
              label,
              placeholder,
              true,
              name === "publicKwh" ? publicKwhNote : null,
              hint ? h("p", { class: "field__hint" }, hint) : null,
              name === "amount" && estimate ? h("p", { class: "field__hint" }, "Cena je odhad, zadaná částka ho nahradí.") : null,
            );
            return name === "publicKwh" ? besideKwh(input, duration) : input;
          })),
    );
    const pct = draft.mode === "pct";
    snapshotFields.replaceChildren(
      textInput("price", "Cena (Kč/kWh)", "např. 4,03"),
      pct ? textInput("cap", "Kapacita baterie (kWh)", "např. 77") : "",
      pct ? textInput("loss", "Ztráty při nabíjení (%)", "např. 12") : "",
    );
  }

  /** Recomputes the notes, the panel and whether the draft can be saved. */
  function update(): void {
    const notes = draftNotes(draft);
    publicKwhNote.textContent = notes.publicKwh ?? "";
    publicKwhNote.hidden = notes.publicKwh === null;
    snapshotNote.textContent = notes.snapshot ?? "";
    snapshotNote.hidden = notes.snapshot === null;

    const impact = sessionEditImpact(ctx.app.doc, editSessionInput(draft), ctx.app.context());
    save.disabled = !impact.ok;
    error.textContent = impact.ok ? "" : impact.error;
    panel.replaceChildren(
      h("p", { class: "session-editor__line session-editor__line--session" }, impact.session),
      ...(impact.ok
        ? impact.months.map((month) =>
            h(
              "p",
              { class: "session-editor__line" },
              h("strong", {}, formatMonthTitle(month.month)),
              ` ${month.text}`,
            ),
          )
        : []),
    );
  }

  save.addEventListener("click", async () => {
    const impact = sessionEditImpact(ctx.app.doc, editSessionInput(draft), ctx.app.context());
    if (!impact.ok) return;
    save.disabled = true;
    const result = await ctx.app.apply(editSession, editSessionInput(draft));
    if (!result.ok) {
      save.disabled = false;
      showToast(result.error, "error");
      return;
    }
    showToast(impact.toast);
    ctx.nav.back();
  });

  const remove = twoStepButton({
    label: "Smazat nabíjení",
    className: "session-editor__delete",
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
    pageHeader(ctx, "Nabíjení", save),
    h(
      "div",
      { class: "screen" },
      h(
        "div",
        { class: "card" },
        switches.kindSwitch,
        field("session-date", "Datum", date),
        switches.modeSwitch,
        modeFields,
        publicDetails,
        textInput("note", "Poznámka", "", false),
      ),
      snapshotCard,
      error,
      remove,
    ),
    panel,
  );
}
