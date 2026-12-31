import { buttonStack } from "../../app/button.ts";
import { h } from "../../app/dom.ts";
import { panel } from "../../app/panel.ts";
import { pickBackupFolder } from "../../app/pick-backup-folder.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { isFirstRun } from "../../core/index.ts";

/**
 * First run (no Sessions): offers bringing the data back, e.g. after a
 * reinstall or on a new phone, by picking the Backup folder (the pick
 * flow's panel opens here) or from a file. Gone once a Session is logged
 * or data restored. Not shown while stored data is unreadable; the error
 * banner offers restoring then.
 */
export function firstRunCard(ctx: ScreenContext): HTMLElement | null {
  if (ctx.app.status.kind !== "ok" || !isFirstRun(ctx.app.doc)) return null;
  const pick = pickBackupFolder(ctx.app, {
    label: "Vybrat složku pro zálohy",
    primary: true,
    onChange: () => ctx.nav.refresh(),
  });
  const restore = restoreFromBackup(ctx.app, "Obnovit ze souboru");
  return panel(
    {},
    h("h2", {}, "Máte zálohu?"),
    h(
      "p",
      {},
      "Pokud jste aplikaci už používali, vyberte složku se zálohami (např. na Disku Google nebo Dokumenty/Nabijeni). " +
        "Data se z ní obnoví a zálohy se budou dál ukládat tam.",
    ),
    buttonStack(pick.button, restore.button),
    pick.panel,
    restore.panel,
  );
}
