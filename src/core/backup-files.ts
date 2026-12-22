// Names of the Backup files (docs/spec.md §6, §11). The writer lives in
// `src/adapters/files.ts`; the names live here so they are tested and
// shared by the automatic Backup, sharing and the pre-import copy.
import { currentMonth, localDate, localTime } from "./dates.ts";

/**
 * The default Backup folder inside the phone's public `Documents/`, used
 * until the user picks one (the picked folder lives in Preferences).
 */
export const DEFAULT_BACKUP_FOLDER = "Nabijeni";

/** The latest automatic Backup, overwritten after every change; the pick flow reads it. */
export const LATEST_BACKUP_FILE = "zaloha.json";

/**
 * Files written after every change, in local time: the latest copy plus
 * the copy for the current calendar month (`zaloha-YYYY-MM.json`, the last
 * state of that month; never pruned).
 */
export function automaticBackupFiles(now: Date): string[] {
  return [LATEST_BACKUP_FILE, `zaloha-${currentMonth(now)}.json`];
}

/**
 * Copy of the current data written right before an import replaces it,
 * in local time: `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json`.
 */
export function preImportBackupFile(now: Date): string {
  return `zaloha-pred-importem-${localDate(now)}-${localTime(now)}.json`;
}

/** Name of the on-demand Backup handed to the share sheet: `zaloha-YYYY-MM-DD.json`. */
export function sharedBackupFile(now: Date): string {
  return `zaloha-${localDate(now)}.json`;
}
