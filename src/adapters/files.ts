import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { DEFAULT_BACKUP_FOLDER, type PickedBackupFolder } from "../core/index.ts";
import { writeFolderFile } from "./backup-folder.ts";

export type FileWriteResult = { ok: true } | { ok: false; error: unknown };

/**
 * Writes (or overwrites) `<name>` in the Backup folder, e.g. the automatic
 * Backup or the pre-import copy. File names come from the core
 * (`automaticBackupFiles`, `preImportBackupFile`). Never throws.
 *
 * A picked folder is written only through its tree grant (no fallback).
 * `null` is the default `Documents/Nabijeni` on the phone: Android 11+
 * needs no storage permission for it, but a file created by an earlier
 * install of the app (before an uninstall) may not be writable. In
 * `npm run dev` the Filesystem plugin keeps that file in IndexedDB.
 */
export async function writeBackupFile(
  folder: PickedBackupFolder | null,
  name: string,
  text: string,
): Promise<FileWriteResult> {
  if (folder) return writeFolderFile(folder, name, text);
  try {
    await Filesystem.writeFile({
      path: `${DEFAULT_BACKUP_FOLDER}/${name}`,
      data: text,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return { ok: true };
  } catch (error) {
    console.error(`Writing ${DEFAULT_BACKUP_FOLDER}/${name} failed`, error);
    return { ok: false, error };
  }
}

export type SharedFile = {
  /** File name the receiving app sees, e.g. `zaloha-2026-11-30.json`. */
  name: string;
  /** Text content, written as UTF-8 (a leading U+FEFF lands as the BOM EF BB BF). */
  text: string;
  /** MIME type for the browser download fallback, e.g. `application/json`. */
  mime: string;
  /** Subject / share sheet title (Czech). */
  title: string;
  /** Message shared along with the file, e.g. in a chat app (optional). */
  message?: string;
};

/**
 * Opens the system share sheet with a text file: writes it to the app's
 * cache and shares its `file:` URI. Closing the sheet without picking an
 * app is not an error. In a desktop browser the file is downloaded instead.
 * Throws when writing or sharing fails.
 */
export async function shareFile({ name, text, mime, title, message }: SharedFile): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    download(name, text, mime);
    return;
  }

  const { uri } = await Filesystem.writeFile({
    path: name,
    data: text,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ title, text: message, files: [uri], dialogTitle: title });
  } catch (error) {
    if (!isShareCanceled(error)) throw error;
  }
}

function isShareCanceled(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.toLowerCase().includes("canceled");
}

function download(name: string, text: string, mime: string): void {
  const href = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = Object.assign(document.createElement("a"), { href, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 0);
}
