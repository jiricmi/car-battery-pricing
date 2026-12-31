import { shareFile } from "../../adapters/files.ts";
import { backupFolder, backupStatus } from "../../app/auto-backup.ts";
import { button, buttonStack } from "../../app/button.ts";
import { h } from "../../app/dom.ts";
import { facts, type Fact } from "../../app/facts.ts";
import { panel, warningTitle } from "../../app/panel.ts";
import { pickBackupFolder } from "../../app/pick-backup-folder.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { section } from "../../app/section.ts";
import { showToast } from "../../app/toast.ts";
import { backupFolderView, backupStatusView, formatDateTime, serializeDocument, sharedBackupFile } from "../../core/index.ts";

/**
 * "Záloha" section (docs/spec.md §5.5): automatic Backup status (or the
 * warning panel when the last attempt failed), the Backup
 * folder, "Vybrat složku pro zálohy" / "Změnit složku", "Sdílet zálohu"
 * and "Obnovit ze zálohy".
 */
export function backupSection(ctx: ScreenContext): HTMLElement {
  const share = button("Sdílet zálohu");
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
  const lastSuccess = backupStatus().lastSuccessAt;
  // In the failing states that need a pick, the pick button sits in the warning panel.
  const fix = status.kind === "warning" ? status.pickLabel : null;
  const pick = pickBackupFolder(ctx.app, {
    label: fix ?? (folder.picked ? "Změnit složku" : "Vybrat složku pro zálohy"),
    primary: fix !== null || !folder.picked,
    onChange: () => ctx.nav.refresh(),
  });
  const restore = restoreFromBackup(ctx.app);
  const folderFact: Fact = [
    "Složka pro zálohy",
    folder.where ? `${folder.name} (${folder.where})` : folder.name,
  ];

  return section(
    "Záloha",
    status.kind === "status"
      ? facts(["Poslední záloha", lastSuccess ? formatDateTime(lastSuccess) : status.text], folderFact)
      : panel(
          { role: "alert" },
          warningTitle("h3", status.title),
          h("p", {}, status.text),
          fix ? pick.button : null,
        ),
    status.kind === "warning" ? facts(folderFact) : null,
    h("p", { class: "hint" }, folder.hint),
    buttonStack(fix ? null : pick.button, share, restore.button),
    pick.panel,
    restore.panel,
  );
}
