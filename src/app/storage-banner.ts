import "./banner.css";
import { buttonRow } from "./button.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";
import { restoreFromBackup, startEmptyAction } from "./restore.ts";

/**
 * Error banner shown on every screen while the stored data can't be read.
 * Nothing is written to storage until the user restores a Backup or
 * explicitly confirms starting empty (`app.replace`).
 */
export function storageBanner(app: AppController): HTMLElement | null {
  const { status } = app;
  if (status.kind === "ok") return null;
  const restore = restoreFromBackup(app);
  const startEmpty = startEmptyAction(app);
  return h(
    "div",
    { class: "banner", role: "alert" },
    h(
      "p",
      {},
      h("strong", {}, status.message),
      " Data v telefonu zůstávají beze změny a nic se neukládá, dokud je neobnovíte ze zálohy nebo nezačnete s prázdnými daty.",
    ),
    buttonRow(restore.button, startEmpty.button),
    restore.panel,
    startEmpty.panel,
  );
}
