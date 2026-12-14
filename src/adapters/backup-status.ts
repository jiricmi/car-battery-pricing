import { Preferences } from "@capacitor/preferences";

/**
 * Outcome of the automatic Backup, kept in its own Preferences keys and
 * never in the document (a Backup must not change what it backs up).
 */
export type BackupStatus = {
  /** Last time every Backup file was written. */
  lastSuccessAt: Date | null;
  /** Set while the most recent attempt failed; cleared by the next success. */
  failedAt: Date | null;
};

const LAST_SUCCESS_KEY = "backup.lastSuccessAt";
const FAILED_KEY = "backup.failedAt";

/** Reads the stored status; unreadable or missing values count as "never". */
export async function readBackupStatus(): Promise<BackupStatus> {
  return {
    lastSuccessAt: await readDate(LAST_SUCCESS_KEY),
    failedAt: await readDate(FAILED_KEY),
  };
}

/** Stores the status. Never throws: losing it only affects what Nastavení shows. */
export async function writeBackupStatus(status: BackupStatus): Promise<void> {
  try {
    await writeDate(LAST_SUCCESS_KEY, status.lastSuccessAt);
    await writeDate(FAILED_KEY, status.failedAt);
  } catch (error) {
    console.error("Writing the Backup status failed", error);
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
