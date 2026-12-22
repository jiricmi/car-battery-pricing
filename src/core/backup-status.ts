// The automatic Backup's outcome as the Záloha card shows it (docs/spec.md §5.5).
import { BACKUP_FOLDER } from "./backup-files.ts";
import { backupFolderView, type PickedBackupFolder } from "./backup-folder.ts";
import { formatDateTime } from "./format.ts";

/**
 * Why the latest automatic Backup to a picked folder failed:
 * `unavailable` (grant gone, folder deleted, provider signed out; only a
 * new pick helps) or `write-failed` (the folder looks fine, likely transient).
 */
export type BackupFailureKind = "unavailable" | "write-failed";

/** Outcome of the automatic Backup, kept in Preferences, never in the document. */
export type BackupStatus = {
  /** Last time every Backup file was written. */
  lastSuccessAt: Date | null;
  /** Set while the most recent attempt failed; cleared by the next success. */
  failedAt: Date | null;
  /** For a failed write to a picked folder; `null` otherwise. */
  failureKind: BackupFailureKind | null;
};

/**
 * How an automatic Backup attempt went. On failure, `folder` says where it
 * was written: the default folder, or a picked folder that `check(uri)`
 * then found still available or not.
 */
export type BackupAttempt = { ok: true } | { ok: false; folder: "default" | "available" | "unavailable" };

/** The status after an attempt: a success clears the failure, a failure keeps the last success. */
export function backupStatusAfter(status: BackupStatus, attempt: BackupAttempt, now: Date): BackupStatus {
  if (attempt.ok) return { lastSuccessAt: now, failedAt: null, failureKind: null };
  const failureKind = attempt.folder === "default" ? null : attempt.folder === "available" ? "write-failed" : "unavailable";
  return { ...status, failedAt: now, failureKind };
}

/** The status line, or the warning box in its place when the last attempt failed. */
export type BackupStatusView =
  | { kind: "status"; text: string }
  | {
      kind: "warning";
      /** Shown bold. */
      title: string;
      text: string;
      /** The pick button inside the box; `null`: no button. */
      pickLabel: string | null;
    };

const DEFAULT_FOLDER_NAME = `Dokumenty/${BACKUP_FOLDER}`;
const DATA_SAVED = "Data v aplikaci jsou uložená.";

export function backupStatusView(status: BackupStatus, folder: PickedBackupFolder | null): BackupStatusView {
  const last = status.lastSuccessAt ? `Poslední záloha: ${formatDateTime(status.lastSuccessAt)}.` : null;
  if (!status.failedAt) return { kind: "status", text: last ?? "Zatím žádná automatická záloha." };

  const when = formatDateTime(status.failedAt);
  if (folder === null) {
    return {
      kind: "warning",
      title: `Zálohu se nedaří uložit (${when}).`,
      text:
        `Do složky ${DEFAULT_FOLDER_NAME} nejde zapisovat, nejspíš kvůli souborům z dřívější instalace. ` +
        `Vyberte složku pro zálohy (může to být i ${DEFAULT_FOLDER_NAME}). ${DATA_SAVED}`,
      pickLabel: "Vybrat složku pro zálohy",
    };
  }
  const lastOrNone = last ?? "Zatím žádná záloha se nepovedla.";
  if (status.failureKind !== "unavailable") {
    return {
      kind: "warning",
      title: `Poslední záloha se nepovedla (${when}).`,
      text: `Zkusí se znovu při další změně. ${lastOrNone} ${DATA_SAVED}`,
      pickLabel: null,
    };
  }
  const { name, where } = backupFolderView(folder);
  return {
    kind: "warning",
    title: "Složka pro zálohy není dostupná.",
    text: `Aplikace už nemá přístup ke složce ${where ? `${name} (${where})` : name}. ${lastOrNone} ${DATA_SAVED}`,
    pickLabel: "Vybrat složku znovu",
  };
}
