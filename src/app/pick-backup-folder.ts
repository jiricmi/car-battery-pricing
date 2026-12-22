// The pick flow (docs/spec.md §6): "Vybrat složku pro zálohy" /
// "Změnit složku". Picks a folder, reads its `zaloha.json` and lets the
// core decide (`pickOutcome`). Missing or same data → the folder becomes
// the Backup folder at once. The panel is where the choice for a folder
// that already holds a different Backup goes (#103).
import { pickFolder, readFolderFile, releaseFolder } from "../adapters/backup-folder.ts";
import {
  LATEST_BACKUP_FILE,
  pickOutcome,
  serializeDocument,
  type PickedBackupFolder,
} from "../core/index.ts";
import { backupFolder, useBackupFolder } from "./auto-backup.ts";
import type { AppController } from "./controller.ts";
import { h } from "./dom.ts";
import type { ActionWithPanel } from "./restore.ts";
import { showToast } from "./toast.ts";

const FOLDER_NOT_SAVED = "Složku pro zálohy se nepodařilo uložit.";

export type PickFolderOptions = {
  label: string;
  primary?: boolean;
  /** Called after the Backup folder changed, e.g. `nav.refresh`. */
  onChange: () => void;
};

/** A button running the pick flow and the panel the flow opens; the caller places both. */
export function pickBackupFolder(app: AppController, { label, primary = false, onChange }: PickFolderOptions): ActionWithPanel {
  const button = h("button", { class: primary ? "button button--primary" : "button", type: "button" }, label);
  const panel = h("div", { class: "restore__slot" });
  // While stored data is unreadable the app only shows a placeholder document.
  button.disabled = app.status.kind !== "ok";

  button.addEventListener("click", async () => {
    button.disabled = true;
    panel.replaceChildren();
    try {
      if (await runPickFlow(app)) onChange();
    } finally {
      button.disabled = false;
    }
  });

  return { button, panel };
}

/** Steps 1–2 and 4 of the pick flow. True when the Backup folder changed. */
async function runPickFlow(app: AppController): Promise<boolean> {
  const picked = await pickFolder();
  if (!picked) return false;

  const outcome = pickOutcome(await readFolderFile(picked, LATEST_BACKUP_FILE), app.doc, app.context());
  switch (outcome.kind) {
    case "use-folder":
      return adopt(app, picked);
    default:
      // A different (or unreadable) Backup is already there. Until the
      // choice panel lands (#103) nothing is overwritten: cancel.
      await cancelPick(picked);
      showToast(`Ve složce ${picked.name} už je jiná záloha, nic se nezměnilo.`, "error");
      return false;
  }
}

/** The folder becomes the Backup folder and gets the current state at once. */
async function adopt(app: AppController, picked: PickedBackupFolder): Promise<boolean> {
  const ok = await useBackupFolder(picked, serializeDocument(app.doc), app.context().now);
  if (!ok) {
    await cancelPick(picked);
    showToast(FOLDER_NOT_SAVED, "error");
  }
  return ok;
}

/** "Zrušit": gives up the new grant unless it is the current Backup folder's. */
async function cancelPick(picked: PickedBackupFolder): Promise<void> {
  if (picked.uri !== backupFolder()?.uri) await releaseFolder(picked);
}
