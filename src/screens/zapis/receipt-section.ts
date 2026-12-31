// "Vyplnit z dokladu" above the Veřejně inputs of Zápis, and the notes under
// them after reading a Receipt (docs/spec.md §5.1).
import "./receipt.css";
import type { AppController } from "../../app/controller.ts";
import { button } from "../../app/button.ts";
import { runningCellBar } from "../../app/cell-bar.ts";
import { h, unbroken } from "../../app/dom.ts";
import { errorLine } from "../../app/error-line.ts";
import { icon, type IconName } from "../../app/icon.ts";
import { panel } from "../../app/panel.ts";
import { pickFile } from "../../app/pick-file.ts";
import type { ReceiptField, ReceiptNote } from "../../core/index.ts";
import { dropReceipt, isReadingReceipt, receiptError, startReadingReceipt } from "./receipt-reading.ts";

const ML_KIT_SUMMARY = "Text čte Google ML Kit v telefonu";
const ML_KIT_NOTE =
  "Text čte Google ML Kit přímo v telefonu, doklad se nikam neodesílá. " +
  "Služby Google Play při tom Googlu posílají anonymní statistiky použití.";

export type ReceiptSection = {
  element: HTMLElement;
  /** Shows the reading as it is now; `filled`: values from a Receipt are in the form to check. */
  show(filled: boolean): void;
};

export function receiptSection(app: AppController): ReceiptSection {
  const pickButton = (label: string, accept: string): HTMLButtonElement => {
    const pick = button(label);
    pick.addEventListener("click", async () => {
      const file = await pickFile(accept);
      if (file) await startReadingReceipt(app, file);
    });
    return pick;
  };

  const image = pickButton("Snímek nebo fotka", "image/*");
  const pdf = pickButton("PDF", "application/pdf");
  const buttons = h("div", { class: "receipt__buttons" }, image, pdf);

  const cancel = button("Zrušit");
  cancel.addEventListener("click", dropReceipt);
  const progress = h("div", { class: "receipt__progress" }, runningCellBar("Čtení dokladu"), cancel);

  const error = errorLine("alert");
  const status = h("span", { role: "status" });
  const element = panel(
    {},
    h("p", { class: "receipt__status" }, icon("scan-text"), status),
    error.element,
    buttons,
    progress,
    h("details", { class: "receipt__ml-kit" }, h("summary", {}, ML_KIT_SUMMARY), h("p", {}, ML_KIT_NOTE)),
  );

  function show(filled: boolean): void {
    const reading = isReadingReceipt();
    const hadFocus = buttons.contains(document.activeElement) || progress.contains(document.activeElement);
    const swapped = buttons.hidden !== reading;
    buttons.hidden = reading;
    progress.hidden = !reading;
    // The focused button may have just been hidden.
    if (hadFocus && swapped) (reading ? cancel : image).focus({ preventScroll: true });

    error.show(receiptError());
    setText(status, reading ? "Čtu doklad…" : filled ? "Zkontrolujte hodnoty podle dokladu." : "Vyplnit z dokladu:");
  }

  return { element, show };
}

export type ReceiptNoteView = {
  element: HTMLElement;
  /** The ID of its text, for the input's `aria-describedby`. */
  id: string;
  show(note: ReceiptNote | undefined): void;
};

/** Which icon says where the value came from. */
const NOTE_ICONS: Record<ReceiptNote["kind"], IconName> = {
  receipt: "check",
  history: "history",
  empty: "circle-dashed",
  offered: "triangle-alert",
};

/** The note under `field`; `onTake`: "Použít" was tapped. */
export function receiptNoteView(field: ReceiptField, onTake: () => void): ReceiptNoteView {
  const id = `zapis-${field}-receipt`;
  const text = h("span", { id });
  // The text describes which value it takes; all of them read just "Použít".
  const take = button("Použít", "link");
  take.setAttribute("aria-describedby", id);
  const element = h("p", { class: "receipt-note", tabindex: "-1" }, h("span", { class: "receipt-note__text" }, text), take);
  let shown: ReceiptNote["kind"] | undefined;
  take.addEventListener("click", () => {
    onTake();
    // The button is gone now.
    element.focus({ preventScroll: true });
  });

  return {
    element,
    id,
    show(note) {
      element.hidden = !note;
      if (note && note.kind !== shown) {
        element.querySelector(".icon")?.remove();
        text.before(icon(NOTE_ICONS[note.kind], 16));
        shown = note.kind;
      }
      setText(text, unbroken(note?.text ?? ""));
      take.hidden = note?.kind !== "offered";
      element.classList.toggle("receipt-note--empty", note?.kind === "empty");
    },
  };
}

/** Leaves an unchanged text alone, so a screen reader doesn't repeat it. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
