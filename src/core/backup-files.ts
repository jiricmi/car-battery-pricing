// Names of the Backup files (docs/spec.md §6, §11). The writer lives in
// `src/adapters/backup.ts`; the names live here so they are tested and
// shared by the automatic Backup, sharing and the pre-import copy.

/** Folder inside the phone's public `Documents/` that holds every Backup file. */
export const BACKUP_FOLDER = "Nabijeni";

/** The latest automatic Backup, overwritten after every change. */
const LATEST_BACKUP = "zaloha.json";

/**
 * Files written after every change, in local time: the latest copy plus
 * the copy for the current calendar month (`zaloha-YYYY-MM.json`, the last
 * state of that month; never pruned).
 */
export function automaticBackupFiles(now: Date): string[] {
  return [LATEST_BACKUP, `zaloha-${yearMonth(now)}.json`];
}

/**
 * Copy of the current data written right before an import replaces it,
 * in local time: `zaloha-pred-importem-YYYY-MM-DD-HHmmss.json`.
 */
export function preImportBackupFile(now: Date): string {
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `zaloha-pred-importem-${yearMonthDay(now)}-${time}.json`;
}

/** Name of the on-demand Backup handed to the share sheet: `zaloha-YYYY-MM-DD.json`. */
export function sharedBackupFile(now: Date): string {
  return `zaloha-${yearMonthDay(now)}.json`;
}

function yearMonthDay(date: Date): string {
  return `${yearMonth(date)}-${pad(date.getDate())}`;
}

function yearMonth(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
