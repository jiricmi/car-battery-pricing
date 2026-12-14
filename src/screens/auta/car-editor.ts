// Full-screen Car editor (docs/spec.md §5.4): name, capacity, losses, the
// Car's history and delete. Opened from the Auta list and from the Zápis
// Car selector ("＋ Přidat auto…"). Back arrow / Zrušit discard the draft.
import {
  addCar,
  carUsage,
  deleteCar,
  editCar,
  type CarFieldsInput,
  type CommandResult,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { formatUsage } from "./car-format.ts";

export type CarEditorOptions = {
  /** The Car to edit; without it the editor adds a new Car. */
  carId?: string;
  /** Called with the saved Car's ID instead of just going back. */
  onSaved?(carId: string, ctx: ScreenContext): void;
};

/** Losses prefilled for a new Car, as in the default Car. */
const DEFAULT_LOSS = "12";

export function carEditorPage({ carId, onSaved }: CarEditorOptions = {}): Page {
  // The draft lives as long as the page, so re-renders keep what is typed.
  let draft: CarFieldsInput | null = null;
  let touched = false;

  return {
    render(ctx) {
      const { doc } = ctx.app;
      const car = carId === undefined ? undefined : doc.cars.find((candidate) => candidate.id === carId);
      draft ??= car
        ? { name: car.name, cap: inputNumber(car.cap), loss: inputNumber(car.loss) }
        : { name: "", cap: "", loss: DEFAULT_LOSS };
      const fields = draft;

      /** The save command on the current draft (also used as a dry run). */
      const save = (): CommandResult =>
        carId === undefined
          ? addCar(ctx.app.doc, fields, ctx.app.context())
          : editCar(ctx.app.doc, { ...fields, id: carId }, ctx.app.context());

      const error = h("p", { class: "field__error", "aria-live": "polite" });
      const submit = h("button", { class: "button button--primary", type: "submit" }, "Uložit");
      const cancel = h("button", { class: "button", type: "button" }, "Zrušit");
      cancel.addEventListener("click", () => ctx.nav.back());

      function update(): void {
        const check = save();
        submit.disabled = !check.ok;
        // A new Car starts empty; don't complain before anything is typed.
        error.textContent = check.ok || !touched ? "" : check.error;
      }

      const input = (name: keyof CarFieldsInput, label: string, attributes: Record<string, string>): HTMLElement => {
        const id = `car-${name}`;
        const element = h("input", {
          class: "field__input",
          id,
          type: "text",
          autocomplete: "off",
          value: fields[name],
          ...attributes,
        });
        element.addEventListener("input", () => {
          fields[name] = element.value;
          touched = true;
          update();
        });
        return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), element);
      };

      const form = h(
        "form",
        { class: "card", novalidate: true },
        input("name", "Název", { placeholder: "např. Zoe" }),
        input("cap", "Kapacita baterie (kWh)", { inputmode: "decimal", placeholder: "např. 52,5" }),
        input("loss", "Ztráty při nabíjení (%)", { inputmode: "decimal", placeholder: "např. 12" }),
        error,
        h("p", { class: "card__hint" }, "Změna se týká jen nových nabíjení, stará se nepřepočítají."),
        h("div", { class: "car-editor__actions" }, submit, cancel),
      );
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submit.disabled) return;
        submit.disabled = true;
        const result =
          carId === undefined
            ? await ctx.app.apply(addCar, { ...fields })
            : await ctx.app.apply(editCar, { ...fields, id: carId });
        if (!result.ok) {
          touched = true;
          update();
          showToast(result.error, "error");
          return;
        }
        // A new Car is appended last.
        const savedId = carId ?? result.doc.cars[result.doc.cars.length - 1]!.id;
        showToast(carId === undefined ? `Auto přidáno: ${fields.name.trim()}` : "Auto uloženo");
        if (onSaved) onSaved(savedId, ctx);
        else ctx.nav.back();
      });

      update();
      const title = carId === undefined ? "Nové auto" : (car?.name ?? fields.name);
      return h(
        "section",
        { class: "car-editor" },
        pageHeader(ctx, title),
        h(
          "div",
          { class: "screen" },
          form,
          carId === undefined ? null : historyCard(ctx, carId),
          carId === undefined ? null : deleteCard(ctx, carId),
        ),
      );
    },
  };
}

/** "Historie": the Car's Sessions and their kWh. */
function historyCard(ctx: ScreenContext, carId: string): HTMLElement {
  const usage = carUsage(ctx.app.doc, carId);
  return h(
    "div",
    { class: "card" },
    h("h2", { class: "card__title" }, "Historie"),
    h("p", { class: "car-editor__history" }, `${formatUsage(usage)} celkem`),
  );
}

/** "Smazat" (two-step), or disabled with the reason it can't be deleted. */
function deleteCard(ctx: ScreenContext, carId: string): HTMLElement {
  const check = deleteCar(ctx.app.doc, { id: carId }, ctx.app.context());
  const button = twoStepButton({
    label: "Smazat",
    onConfirm: async () => {
      const result = await ctx.app.apply(deleteCar, { id: carId });
      if (!result.ok) {
        showToast(result.error, "error");
        return;
      }
      showToast("Auto smazáno");
      ctx.nav.back();
    },
  });
  button.disabled = !check.ok;
  return h(
    "div",
    { class: "card" },
    button,
    check.ok ? null : h("p", { class: "card__hint" }, check.error),
  );
}

/** A stored number as it is typed into a field: 52.5 → "52,5". */
function inputNumber(value: number): string {
  return String(value).replace(".", ",");
}
