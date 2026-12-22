// The automatic Backup: after every persisted change the whole document is
// written to the Backup folder (docs/spec.md §6): the picked folder, or
// `Documents/Nabijeni/` until the user picks one. A failure only warns
// (toast + Nastavení); the change itself is already saved.
import { releaseFolder } from "../adapters/backup-folder.ts";
import {
  readBackupFolder,
  readBackupStatus,
  writeBackupFolder,
  writeBackupStatus,
  type BackupStatus,
} from "../adapters/backup-status.ts";
import { writeBackupFile, type FileWriteResult } from "../adapters/files.ts";
import { automaticBackupFiles, type CommandResult, type PickedBackupFolder } from "../core/index.ts";
import type { PersistedChange } from "./controller.ts";
import { showToast } from "./toast.ts";

export type { BackupStatus } from "../adapters/backup-status.ts";

export const FOLDER_NOT_SAVED = "Složku pro zálohy se nepodařilo uložit.";
const BACKUP_FAILED = "Zálohu do telefonu se nepodařilo uložit. Data v aplikaci jsou uložená.";

let status: BackupStatus = { lastSuccessAt: null, failedAt: null };
let folder: PickedBackupFolder | null = null;

/** The outcome of the latest automatic Backup, for Nastavení's "Záloha" section. */
export function backupStatus(): BackupStatus {
  return status;
}

/** The picked Backup folder, `null` on the default `Documents/Nabijeni`. */
export function backupFolder(): PickedBackupFolder | null {
  return folder;
}

/** Loads the stored Backup status and folder; call once at startup. */
export async function loadBackupStatus(): Promise<void> {
  status = await readBackupStatus();
  folder = await readBackupFolder();
}

/** Writes one file (e.g. the pre-import copy) to the current Backup folder. Never throws. */
export function writeToBackupFolder(name: string, text: string): Promise<FileWriteResult> {
  return writeBackupFile(folder, name, text);
}

/**
 * The after-persist hook: `app.onPersisted(backUpAfterChange)`. It finishes
 * before the screens re-render, so Nastavení shows the outcome of the
 * change just made.
 */
export async function backUpAfterChange({ text, now }: PersistedChange): Promise<void> {
  await backUp(text, now);
}

/**
 * Makes `picked` the Backup folder (pick flow step 4): stores it, releases
 * the grant on a previously picked folder (its files stay), clears the
 * failure status and writes the current state there at once. Returns
 * false, with nothing changed, when the folder couldn't be stored.
 */
export async function useBackupFolder(picked: PickedBackupFolder, text: string, now: Date): Promise<boolean> {
  if (!(await writeBackupFolder(picked)).ok) return false;
  const previous = folder;
  folder = picked;
  await releasePrevious(previous, picked);

  status = { ...status, failedAt: null };
  await backUp(text, now);
  return true;
}

/**
 * "Obnovit" in the pick flow: runs `restore` (an `app.replace`) with
 * `picked` already the Backup folder, so the pre-import copy and the
 * Backup of the restored data go there and nothing to the previous folder.
 * When the folder can't be stored or `restore` fails, the previous folder
 * stays and its grant is kept.
 */
export async function restoreIntoBackupFolder(
  picked: PickedBackupFolder,
  restore: () => Promise<CommandResult>,
): Promise<CommandResult> {
  const previous = folder;
  if (!(await writeBackupFolder(picked)).ok) return { ok: false, error: FOLDER_NOT_SAVED };
  folder = picked;

  const result = await restore();
  if (!result.ok) {
    folder = previous;
    await writeBackupFolder(previous);
    return result;
  }
  // The after-persist hook has written the restored data and set the status.
  await releasePrevious(previous, picked);
  return result;
}

/** Releases the grant on a previously picked folder; its files stay. */
async function releasePrevious(previous: PickedBackupFolder | null, picked: PickedBackupFolder): Promise<void> {
  if (previous && previous.uri !== picked.uri) await releaseFolder(previous);
}

async function backUp(text: string, now: Date): Promise<void> {
  let failed = false;
  // Write every file even if one fails: the monthly copy is still worth
  // having when `zaloha.json` belongs to an earlier install of the app.
  for (const name of automaticBackupFiles(now)) {
    const written = await writeBackupFile(folder, name, text);
    if (!written.ok) failed = true;
  }

  status = failed ? { ...status, failedAt: now } : { lastSuccessAt: now, failedAt: null };
  await writeBackupStatus(status);
  if (failed) showToast(BACKUP_FAILED, "error");
}
