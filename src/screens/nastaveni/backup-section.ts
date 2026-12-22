import "./backup-section.css";
import { shareFile } from "../../adapters/files.ts";
import { backupFolder, backupStatus, type BackupStatus } from "../../app/auto-backup.ts";
import { h } from "../../app/dom.ts";
import { pickBackupFolder } from "../../app/pick-backup-folder.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { backupFolderView, formatDateTime, serializeDocument, sharedBackupFile } from "../../core/index.ts";

/**
 * "Záloha" card (docs/spec.md §5.5): automatic Backup status, the Backup
 * folder, "Vybrat složku pro zálohy" / "Změnit složku", "Sdílet zálohu"
 * and "Obnovit ze zálohy".
 */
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
        title: "Záloha Nabito",
      });
    } catch (error) {
      console.error("Sharing the Backup failed", error);
      showToast("Zálohu se nepodařilo sdílet.", "error");
    } finally {
      share.disabled = false;
    }
  });

  const folder = backupFolderView(backupFolder());
  const pick = pickBackupFolder(ctx.app, {
    label: folder.picked ? "Změnit složku" : "Vybrat složku pro zálohy",
    primary: !folder.picked,
    onChange: () => ctx.nav.refresh(),
  });
  const restore = restoreFromBackup(ctx.app);

  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    statusLine(backupStatus()),
    h(
      "p",
      {},
      "Složka pro zálohy: ",
      h("strong", {}, folder.name),
      folder.where ? ` (${folder.where})` : null,
    ),
    h("div", { class: "backup__actions" }, pick.button, share, restore.button),
    pick.panel,
    restore.panel,
    h("p", { class: "card__hint" }, folder.hint),
  );
}

function statusLine({ lastSuccessAt, failedAt }: BackupStatus): HTMLElement {
  const last = lastSuccessAt ? `Poslední záloha: ${formatDateTime(lastSuccessAt)}.` : null;
  if (failedAt) {
    return h(
      "p",
      { class: "backup__warning", role: "alert" },
      h("strong", {}, `Poslední záloha se nepovedla (${formatDateTime(failedAt)}).`),
      " ",
      last ?? "Zatím žádná záloha se nepovedla.",
      " Data v aplikaci jsou uložená; zkuste „Sdílet zálohu“.",
    );
  }
  return h("p", {}, last ?? "Zatím žádná automatická záloha.");
}
