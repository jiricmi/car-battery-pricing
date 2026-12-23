// "Vyplnit z dokladu" above the Veřejně inputs of Zápis, and the notes under
// them after reading a Receipt (docs/spec.md §5.1).
import "./receipt.css";
import type { AppController } from "../../app/controller.ts";
import { h } from "../../app/dom.ts";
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
    const button = h("button", { class: "button", type: "button" }, label);
    button.addEventListener("click", async () => {
      const file = await pickFile(accept);
      if (file) await startReadingReceipt(app, file);
    });
    return button;
  };

  const image = pickButton("Snímek nebo fotka", "image/*");
  const pdf = pickButton("PDF", "application/pdf");
  const buttons = h("div", { class: "receipt__buttons" }, image, pdf);

  const cancel = h("button", { class: "button", type: "button" }, "Zrušit");
  cancel.addEventListener("click", dropReceipt);
  const progress = h(
    "div",
    { class: "receipt__progress" },
    h("progress", { class: "receipt__bar", "aria-label": "Čtení dokladu" }),
    cancel,
  );

  const error = h("div", { role: "alert" });
  const status = h("p", { class: "receipt__status", role: "status" });
  const element = h(
    "div",
    { class: "receipt" },
    error,
    status,
    buttons,
    progress,
    h("details", { class: "receipt__ml-kit" }, h("summary", {}, ML_KIT_SUMMARY), ML_KIT_NOTE),
  );

  function show(filled: boolean): void {
    const reading = isReadingReceipt();
    const hadFocus = buttons.contains(document.activeElement) || progress.contains(document.activeElement);
    const swapped = buttons.hidden !== reading;
    buttons.hidden = reading;
    progress.hidden = !reading;
    // The focused button may have just been hidden.
    if (hadFocus && swapped) (reading ? cancel : image).focus({ preventScroll: true });

    setText(error, receiptError());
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

/** The note under `field`; `onTake`: "Použít" was tapped. */
export function receiptNoteView(field: ReceiptField, onTake: () => void): ReceiptNoteView {
  const id = `zapis-${field}-receipt`;
  const text = h("span", { id });
  // The text describes which value it takes; all of them read just "Použít".
  const take = h("button", { class: "receipt-note__take", type: "button", "aria-describedby": id }, "Použít");
  const element = h("p", { class: "receipt-note", tabindex: "-1" }, text, " ", take);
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
      setText(text, note?.text ?? "");
      take.hidden = note?.kind !== "offered";
      element.classList.toggle("receipt-note--filled", note?.kind === "receipt" || note?.kind === "history");
    },
  };
}

/** Leaves an unchanged text alone, so a screen reader doesn't repeat it. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
