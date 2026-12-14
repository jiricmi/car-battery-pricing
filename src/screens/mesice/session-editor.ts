// Full-screen Session editor (docs/spec.md §5.3), opened from the month
// detail. The back arrow and Android back discard the draft; "Uložit"
// saves it, "Smazat nabíjení" deletes the Session. The sticky panel shows
// live what saving would do to the Session cost and its month(s).
import "./session-editor.css";
import {
  deleteSession,
  editSession,
  editSessionInput,
  formatMonth,
  localDate,
  sessionEditDraft,
  sessionEditImpact,
  withDraftCar,
  withDraftMode,
  type SessionEditDraft,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { MODE_FIELDS, MODES } from "../session-modes.ts";
import { carSelect } from "../zapis/car-select.ts";
import { capitalize } from "./capitalize.ts";

type TextField = "p1" | "p2" | "kwh" | "start" | "end" | "price" | "cap" | "loss" | "note";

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
  const rates = h("div", { class: "session-editor__fields" });
  const ratesNote = h("p", { class: "card__hint" });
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

  // No "＋ Přidat auto…" here: a new Car is added in Auta or on Zápis.
  const car = carSelect(ctx.app.doc.cars, draft.carId, "session-car");
  car.addEventListener("change", () => {
    set(withDraftCar(ctx.app.doc, draft, car.value));
    renderRates();
    update();
  });

  const modeSwitch = h("div", { class: "mode-switch", role: "radiogroup", "aria-label": "Způsob zápisu" });
  for (const { mode, label } of MODES) {
    const button = h("button", { class: "mode-switch__option", type: "button", role: "radio" }, label);
    button.addEventListener("click", () => {
      set(withDraftMode(ctx.app.doc, draft, mode));
      renderMode();
      renderRates();
      update();
    });
    modeSwitch.append(button);
  }

  const textInput = (name: TextField, label: string, placeholder: string, decimal = true): HTMLElement => {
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
      set({ ...draft, [name]: input.value });
      update();
    });
    return field(id, label, input);
  };

  function renderMode(): void {
    modeSwitch.querySelectorAll<HTMLButtonElement>(".mode-switch__option").forEach((button, index) => {
      button.setAttribute("aria-checked", String(MODES[index]?.mode === draft.mode));
    });
    modeFields.replaceChildren(
      ...MODE_FIELDS[draft.mode].map(({ field: name, label, placeholder }) => textInput(name, label, placeholder)),
    );
  }

  /** Card 2: the price, plus capacity and losses in pct mode. */
  function renderRates(): void {
    const pct = draft.mode === "pct";
    rates.replaceChildren(
      textInput("price", "Cena (Kč/kWh)", "např. 4,03"),
      pct ? textInput("cap", "Kapacita baterie (kWh)", "např. 77") : "",
      pct ? textInput("loss", "Ztráty při nabíjení (%)", "např. 12") : "",
    );
    ratesNote.textContent = pct ? (draft.ratesNote ?? "") : "";
  }

  /** Recomputes the panel and whether the draft can be saved. */
  function update(): void {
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
              h("strong", {}, capitalize(formatMonth(month.month))),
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

  renderMode();
  renderRates();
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
        h("div", { class: "session-editor__row" }, field("session-date", "Datum", date), field("session-car", "Auto", car)),
        modeSwitch,
        modeFields,
        textInput("note", "Poznámka", "", false),
      ),
      h("div", { class: "card" }, h("h2", { class: "card__title" }, "Platilo při zápisu"), rates, ratesNote),
      error,
      remove,
    ),
    panel,
  );
}

function field(id: string, label: string, input: HTMLElement): HTMLElement {
  return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), input);
}
