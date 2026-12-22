import type { FolderBackupFile, PickedBackupFolder } from "../core/index.ts";
import { BackupFolderPlugin } from "./backup-folder-plugin.ts";

/** The system folder picker; `null` when cancelled or when picking failed. Never throws. */
export async function pickFolder(): Promise<PickedBackupFolder | null> {
  try {
    const picked = await BackupFolderPlugin.pick();
    if (picked.cancelled) return null;
    return { uri: picked.uri, name: picked.name, where: picked.where ?? null };
  } catch (error) {
    console.error("Picking the Backup folder failed", error);
    return null;
  }
}

/** Reads `name` from the folder for the pick flow. Never throws. */
export async function readFolderFile(folder: PickedBackupFolder, name: string): Promise<FolderBackupFile> {
  try {
    const read = await BackupFolderPlugin.read({ uri: folder.uri, name });
    return read.missing ? { kind: "missing" } : { kind: "found", text: read.text };
  } catch (error) {
    console.error(`Reading ${name} from ${folder.uri} failed`, error);
    return { kind: "unreadable" };
  }
}

/** Creates or overwrites `name` in the folder. Never throws. */
export async function writeFolderFile(
  folder: PickedBackupFolder,
  name: string,
  text: string,
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  try {
    await BackupFolderPlugin.write({ uri: folder.uri, name, text });
    return { ok: true };
  } catch (error) {
    console.error(`Writing ${name} to ${folder.uri} failed`, error);
    return { ok: false, error };
  }
}

/**
 * `check(uri)`: the grant is still held, the folder exists and supports
 * writes. A failing check counts as unavailable. Never throws.
 */
export async function isFolderAvailable(folder: PickedBackupFolder): Promise<boolean> {
  try {
    return (await BackupFolderPlugin.check({ uri: folder.uri })).available;
  } catch (error) {
    console.error(`Checking ${folder.uri} failed`, error);
    return false;
  }
}

/** Gives up the folder's grant. Never throws. */
export async function releaseFolder(folder: PickedBackupFolder): Promise<void> {
  try {
    await BackupFolderPlugin.release({ uri: folder.uri });
  } catch (error) {
    console.error(`Releasing ${folder.uri} failed`, error);
  }
}
