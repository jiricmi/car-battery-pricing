import "./banner.css";
import { buttonStack } from "./button.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";
import { warningTitle } from "./panel.ts";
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
    warningTitle("h2", status.message),
    h(
      "p",
      {},
      "Data v telefonu zůstávají beze změny a nic se neukládá, dokud je neobnovíte ze zálohy nebo nezačnete s prázdnými daty.",
    ),
    buttonStack(restore.button, startEmpty.button),
    restore.panel,
    startEmpty.panel,
  );
}
