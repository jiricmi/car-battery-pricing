import { Preferences } from "@capacitor/preferences";
import { BACKUP_FAILURE_KINDS, type BackupFailureKind, type BackupStatus, type PickedBackupFolder } from "../core/index.ts";

// The Backup status lives in its own Preferences keys, never in the
// document (a Backup must not change what it backs up).
export type { BackupStatus } from "../core/index.ts";

const LAST_SUCCESS_KEY = "backup.lastSuccessAt";
const FAILED_KEY = "backup.failedAt";
const FAILURE_KIND_KEY = "backup.failureKind";

/** Reads the stored status; unreadable or missing values count as "never". */
export async function readBackupStatus(): Promise<BackupStatus> {
  return {
    lastSuccessAt: await readDate(LAST_SUCCESS_KEY),
    failedAt: await readDate(FAILED_KEY),
    failureKind: await readFailureKind(),
  };
}

/** Stores the status. Never throws: losing it only affects what Nastavení shows. */
export async function writeBackupStatus(status: BackupStatus): Promise<void> {
  try {
    await writeDate(LAST_SUCCESS_KEY, status.lastSuccessAt);
    await writeDate(FAILED_KEY, status.failedAt);
    if (status.failureKind === null) await Preferences.remove({ key: FAILURE_KIND_KEY });
    else await Preferences.set({ key: FAILURE_KIND_KEY, value: status.failureKind });
  } catch (error) {
    console.error("Writing the Backup status failed", error);
  }
}

const FOLDER_KEY = "backup.folder";

/**
 * The picked Backup folder, `null` on the default folder. Unreadable
 * values count as "not picked".
 */
export async function readBackupFolder(): Promise<PickedBackupFolder | null> {
  try {
    const { value } = await Preferences.get({ key: FOLDER_KEY });
    if (value === null) return null;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { uri, name, where } = parsed as Record<string, unknown>;
    if (typeof uri !== "string" || typeof name !== "string") return null;
    return { uri, name, where: typeof where === "string" ? where : null };
  } catch (error) {
    console.error(`Reading ${FOLDER_KEY} failed`, error);
    return null;
  }
}

/** Stores the picked Backup folder (`null`: back to the default). */
export async function writeBackupFolder(folder: PickedBackupFolder | null): Promise<{ ok: boolean }> {
  try {
    if (folder === null) await Preferences.remove({ key: FOLDER_KEY });
    else await Preferences.set({ key: FOLDER_KEY, value: JSON.stringify(folder) });
    return { ok: true };
  } catch (error) {
    console.error(`Writing ${FOLDER_KEY} failed`, error);
    return { ok: false };
  }
}

async function readDate(key: string): Promise<Date | null> {
  try {
    const { value } = await Preferences.get({ key });
    if (value === null) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch (error) {
    console.error(`Reading ${key} failed`, error);
    return null;
  }
}

async function writeDate(key: string, date: Date | null): Promise<void> {
  if (date === null) await Preferences.remove({ key });
  else await Preferences.set({ key, value: date.toISOString() });
}

async function readFailureKind(): Promise<BackupFailureKind | null> {
  try {
    const { value } = await Preferences.get({ key: FAILURE_KIND_KEY });
    return BACKUP_FAILURE_KINDS.find((kind) => kind === value) ?? null;
  } catch (error) {
    console.error(`Reading ${FAILURE_KIND_KEY} failed`, error);
    return null;
  }
}
