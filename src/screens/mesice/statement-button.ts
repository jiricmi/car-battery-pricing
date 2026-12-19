// "Vyúčtování" at the bottom of the month detail (docs/spec.md §5.2, §7): shares the
// month's Statement CSV through the system share sheet.
import { shareFile } from "../../adapters/files.ts";
import { h } from "../../app/dom.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { formatMonth, statement } from "../../core/index.ts";

/** The "Vyúčtování" button of `month` ("YYYY-MM"); the caller hides it when the month has no Sessions. */
export function statementButton(ctx: ScreenContext, month: string): HTMLElement {
  const button = h("button", { class: "button button--primary statement-button", type: "button" }, "Vyúčtování");
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const { fileName, csv, shareText } = statement(ctx.app.doc, month);
      await shareFile({
        name: fileName,
        text: csv,
        mime: "text/csv",
        title: `Vyúčtování ${formatMonth(month)}`,
        message: shareText,
      });
    } catch (error) {
      console.error("Sharing the Statement failed", error);
      showToast("Vyúčtování se nepodařilo sdílet.", "error");
    } finally {
      button.disabled = false;
    }
  });
  return button;
}
