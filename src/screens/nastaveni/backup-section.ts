import "./backup-section.css";
import { shareFile } from "../../adapters/files.ts";
import { backupStatus, type BackupStatus } from "../../app/auto-backup.ts";
import { h } from "../../app/dom.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { serializeDocument, sharedBackupFile } from "../../core/index.ts";

const dateTime = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeStyle: "short" });

/** "Záloha" card: automatic Backup status, "Sdílet zálohu" and "Obnovit ze zálohy". */
export function backupSection(ctx: ScreenContext): HTMLElement {
  const share = h("button", { class: "button", type: "button" }, "Sdílet zálohu");
  // While stored data is unreadable the app only shows a placeholder document.
  const readable = ctx.app.status.kind === "ok";
  share.disabled = !readable;

  share.addEventListener("click", async () => {
    share.disabled = true;
    try {
      await shareFile({
        name: sharedBackupFile(ctx.app.context().now),
        text: serializeDocument(ctx.app.doc),
        mime: "application/json",
        title: "Záloha Nabíjení",
      });
    } catch (error) {
      console.error("Sharing the Backup failed", error);
      showToast("Zálohu se nepodařilo sdílet.", "error");
    } finally {
      share.disabled = false;
    }
  });

  const restore = restoreFromBackup(ctx.app);

  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    statusLine(backupStatus()),
    h("div", { class: "backup__actions" }, share, restore.button),
    restore.panel,
    h(
      "p",
      { class: "card__hint" },
      "Po každé změně se data uloží do telefonu do složky Dokumenty/Nabijeni.",
    ),
  );
}

function statusLine({ lastSuccessAt, failedAt }: BackupStatus): HTMLElement {
  const last = lastSuccessAt ? `Poslední záloha: ${dateTime.format(lastSuccessAt)}.` : null;
  if (failedAt) {
    return h(
      "p",
      { class: "backup__warning", role: "alert" },
      h("strong", {}, `Poslední záloha se nepovedla (${dateTime.format(failedAt)}).`),
      " ",
      last ?? "Zatím žádná záloha se nepovedla.",
      " Data v aplikaci jsou uložená; zkuste „Sdílet zálohu“.",
    );
  }
  return h("p", {}, last ?? "Zatím žádná automatická záloha.");
}
