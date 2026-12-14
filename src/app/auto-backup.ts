// The automatic Backup: after every persisted change the whole document is
// written to `Documents/Nabijeni/` (docs/spec.md §6). A failure only warns
// (toast + Nastavení); the change itself is already saved.
import { readBackupStatus, writeBackupStatus, type BackupStatus } from "../adapters/backup-status.ts";
import { writeBackupFile } from "../adapters/files.ts";
import { automaticBackupFiles } from "../core/index.ts";
import type { PersistedChange } from "./controller.ts";
import { showToast } from "./toast.ts";

export type { BackupStatus } from "../adapters/backup-status.ts";

const BACKUP_FAILED = "Zálohu do telefonu se nepodařilo uložit. Data v aplikaci jsou uložená.";

let status: BackupStatus = { lastSuccessAt: null, failedAt: null };

/** The outcome of the latest automatic Backup, for Nastavení's "Záloha" section. */
export function backupStatus(): BackupStatus {
  return status;
}

/** Loads the stored Backup status; call once at startup. */
export async function loadBackupStatus(): Promise<void> {
  status = await readBackupStatus();
}

/**
 * The after-persist hook: `app.onPersisted(backUpAfterChange)`. It finishes
 * before the screens re-render, so Nastavení shows the outcome of the
 * change just made.
 */
export async function backUpAfterChange({ text, now }: PersistedChange): Promise<void> {
  let failed = false;
  // Write every file even if one fails: the monthly copy is still worth
  // having when `zaloha.json` belongs to an earlier install of the app.
  for (const name of automaticBackupFiles(now)) {
    const written = await writeBackupFile(name, text);
    if (!written.ok) failed = true;
  }

  status = failed ? { ...status, failedAt: now } : { lastSuccessAt: now, failedAt: null };
  await writeBackupStatus(status);
  if (failed) showToast(BACKUP_FAILED, "error");
}
