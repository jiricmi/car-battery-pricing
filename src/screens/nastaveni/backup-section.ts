import "./backup-section.css";
import { shareFile } from "../../adapters/files.ts";
import { backupFolder, backupStatus } from "../../app/auto-backup.ts";
import { h } from "../../app/dom.ts";
import { pickBackupFolder } from "../../app/pick-backup-folder.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { backupFolderView, backupStatusView, serializeDocument, sharedBackupFile } from "../../core/index.ts";

/**
 * "Záloha" card (docs/spec.md §5.5): automatic Backup status (or the
 * warning box when the last attempt failed), the Backup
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
  const status = backupStatusView(backupStatus(), backupFolder());
  // In the failing states that need a pick, the pick button sits in the warning box.
  const fix = status.kind === "warning" ? status.pickLabel : null;
  const pick = pickBackupFolder(ctx.app, {
    label: fix ?? (folder.picked ? "Změnit složku" : "Vybrat složku pro zálohy"),
    primary: fix !== null || !folder.picked,
    onChange: () => ctx.nav.refresh(),
  });
  const restore = restoreFromBackup(ctx.app);

  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Záloha"),
    status.kind === "status"
      ? h("p", {}, status.text)
      : h(
          "div",
          { class: "backup__warning", role: "alert" },
          h("p", {}, h("strong", {}, status.title), " ", status.text),
          fix ? h("div", { class: "backup__actions" }, pick.button) : null,
        ),
    h(
      "p",
      {},
      "Složka pro zálohy: ",
      h("strong", {}, folder.name),
      folder.where ? ` (${folder.where})` : null,
    ),
    h("div", { class: "backup__actions" }, fix ? null : pick.button, share, restore.button),
    pick.panel,
    restore.panel,
    h("p", { class: "card__hint" }, folder.hint),
  );
}
