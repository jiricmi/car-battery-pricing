// Dev-only stand-in for the BackupFolder plugin (`npm run dev`): simulated
// folders kept in localStorage, picked through `prompt()`. Never used on
// the phone. From the devtools console, `backupFolderWeb` lists the files
// and simulates failures:
//   backupFolderWeb.files()              every simulated folder's files
//   backupFolderWeb.put(uri, name, text) drop a file into a folder
//   backupFolderWeb.revoke(uri)          grant lost → check() says unavailable
//   backupFolderWeb.failWrites = true    write() rejects (transient error)
import { WebPlugin } from "@capacitor/core";
import type { BackupFolderPluginApi } from "./backup-folder-plugin.ts";

const FILES_KEY = "backupFolderWeb.files";
const GRANTS_KEY = "backupFolderWeb.grants";
/** Folder names starting with this are "on the phone"; others are on "Disk Google". */
const PHONE_PREFIX = "telefon:";

type Folders = Record<string, Record<string, string>>;

const load = <T>(key: string, empty: T): T => {
  const raw = localStorage.getItem(key);
  return raw === null ? empty : (JSON.parse(raw) as T);
};
const save = (key: string, value: unknown): void => localStorage.setItem(key, JSON.stringify(value));

const grants = (): string[] => load<string[]>(GRANTS_KEY, []);
const folders = (): Folders => load<Folders>(FILES_KEY, {});

const devtools = {
  failWrites: false,
  files: folders,
  put(uri: string, name: string, text: string): void {
    const all = folders();
    save(FILES_KEY, { ...all, [uri]: { ...all[uri], [name]: text } });
  },
  revoke(uri: string): void {
    save(GRANTS_KEY, grants().filter((granted) => granted !== uri));
  },
};
Object.assign(globalThis, { backupFolderWeb: devtools });

export class BackupFolderWeb extends WebPlugin implements BackupFolderPluginApi {
  async pick(): ReturnType<BackupFolderPluginApi["pick"]> {
    const answer = prompt(
      `Simulated folder picker (dev). Folder name, empty = cancel. Prefix "${PHONE_PREFIX}" = on the phone.`,
      "Nabito zálohy",
    );
    const input = answer?.trim();
    if (!input) return { cancelled: true };

    const onPhone = input.startsWith(PHONE_PREFIX);
    const name = onPhone ? input.slice(PHONE_PREFIX.length).trim() : input;
    const uri = `web-folder:${onPhone ? "phone" : "drive"}/${encodeURIComponent(name)}`;
    if (!grants().includes(uri)) save(GRANTS_KEY, [...grants(), uri]);
    return { cancelled: false, uri, name, where: onPhone ? "phone" : "Disk Google" };
  }

  async check({ uri }: { uri: string }): Promise<{ available: boolean }> {
    return { available: grants().includes(uri) };
  }

  async read({ uri, name }: { uri: string; name: string }): ReturnType<BackupFolderPluginApi["read"]> {
    this.requireGrant(uri);
    const text = folders()[uri]?.[name];
    return text === undefined ? { missing: true } : { missing: false, text };
  }

  async write({ uri, name, text }: { uri: string; name: string; text: string }): Promise<void> {
    this.requireGrant(uri);
    if (devtools.failWrites) throw new Error("Simulated write failure");
    devtools.put(uri, name, text);
  }

  async release({ uri }: { uri: string }): Promise<void> {
    devtools.revoke(uri);
  }

  private requireGrant(uri: string): void {
    if (!grants().includes(uri)) throw new Error(`No grant for ${uri}`);
  }
}
