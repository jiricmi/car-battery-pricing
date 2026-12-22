import { registerPlugin } from "@capacitor/core";

/**
 * The local Capacitor plugin for the picked Backup folder (Storage Access
 * Framework, `android/app/src/main/java/…/BackupFolderPlugin.java`). In
 * `npm run dev` a simulated folder stands in (`backup-folder-web.ts`).
 * Every method except `pick` and `check` rejects on failure.
 */
export type BackupFolderPluginApi = {
  /**
   * Opens the system folder picker and takes a persistable read + write
   * grant. `where` is `phone` for local storage, otherwise the provider
   * app's label (e.g. "Disk Google"); absent when unknown.
   */
  pick(): Promise<{ cancelled: true } | { cancelled: false; uri: string; name: string; where?: string }>;
  /** Available: the grant is still held, the folder exists and supports writes. */
  check(options: { uri: string }): Promise<{ available: boolean }>;
  read(options: { uri: string; name: string }): Promise<{ missing: true } | { missing: false; text: string }>;
  /** Creates the file or overwrites it in place. */
  write(options: { uri: string; name: string; text: string }): Promise<void>;
  /** Gives up the grant; resolves even when there was none. */
  release(options: { uri: string }): Promise<void>;
};

/** The SAF plugin; the registration name matches `@CapacitorPlugin(name = "BackupFolder")`. */
export const BackupFolderPlugin = registerPlugin<BackupFolderPluginApi>("BackupFolder", {
  web: () => import("./backup-folder-web.ts").then(({ BackupFolderWeb }) => new BackupFolderWeb()),
});
