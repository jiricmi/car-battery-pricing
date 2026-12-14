import { h } from "../../app/dom.ts";
import { restoreFromBackup } from "../../app/restore.ts";
import type { ScreenContext } from "../../app/screen.ts";
import { BACKUP_FOLDER, isFirstRun } from "../../core/index.ts";

/**
 * First run (no Sessions, no Payments): offers restoring from a Backup,
 * e.g. after a reinstall. Gone once a Session is logged or data restored. Not
 * shown while stored data is unreadable; the error banner offers it then.
 */
export function firstRunCard(ctx: ScreenContext): HTMLElement | null {
  if (ctx.app.status.kind !== "ok" || !isFirstRun(ctx.app.doc)) return null;
  const restore = restoreFromBackup(ctx.app);
  return h(
    "section",
    { class: "card" },
    h("h2", { class: "card__title" }, "Máte zálohu?"),
    h(
      "p",
      {},
      `Pokud jste aplikaci už používali, obnovte data ze zálohy, např. ze souboru zaloha.json ve složce Dokumenty/${BACKUP_FOLDER}.`,
    ),
    h("div", { class: "restore__actions" }, restore.button),
    restore.panel,
  );
}
