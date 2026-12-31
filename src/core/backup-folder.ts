// The Backup folder (docs/spec.md §6): what picking a folder leads to.
import { DEFAULT_BACKUP_FOLDER } from "./backup-files.ts";
import type { CommandContext } from "./context.ts";
import type { Doc } from "./doc.ts";
import { defaultDocument, isFirstRun, loadDocument } from "./load.ts";

/**
 * A Backup folder the user picked (kept in Preferences, never in the
 * document). `null` wherever one is expected means the default folder,
 * `Documents/Nabijeni`.
 */
export type PickedBackupFolder = {
  /** SAF tree URI holding the persistable grant. */
  uri: string;
  /** The folder's display name, e.g. "Nabito zálohy". */
  name: string;
  /** `phone` for local storage, else the provider app's label (e.g. "Disk Google"); `null` when unknown. */
  where: string | null;
};

/** The folder line of the Záloha section (`Složka pro zálohy: <name> (<where>)`) and hint. */
export type BackupFolderView = {
  picked: boolean;
  name: string;
  /** Shown in parentheses after the name; `null`: the name alone. */
  where: string | null;
  hint: string;
};

/** The default Backup folder as the app names it (`Documents/` is `Dokumenty` in Czech). */
export const DEFAULT_FOLDER_NAME = `Dokumenty/${DEFAULT_BACKUP_FOLDER}`;
const ON_PHONE = "v telefonu";

/** How the Záloha section describes the Backup folder (docs/spec.md §5.5). */
export function backupFolderView(folder: PickedBackupFolder | null): BackupFolderView {
  const name = folder?.name ?? DEFAULT_FOLDER_NAME;
  const onPhone = folder === null || folder.where === "phone";
  if (onPhone) {
    return {
      picked: folder !== null,
      name,
      where: ON_PHONE,
      hint:
        `Po každé změně se data uloží jen do tohoto telefonu (${name}). Při ztrátě nebo výměně telefonu by se ztratila; ` +
        "vyberte složku na Disku Google nebo jinde mimo telefon. Vytvořte pro zálohy vlastní podsložku.",
    };
  }
  const provider = folder.where;
  return {
    picked: true,
    name,
    where: provider,
    hint:
      "Po každé změně se data uloží do této složky." +
      (provider ? ` Nahrání mimo telefon zajišťuje aplikace ${provider}.` : ""),
  };
}

/** What reading `zaloha.json` from a just-picked folder gave. */
export type FolderBackupFile =
  | { kind: "missing" }
  /** The file is there but couldn't be read (provider error). */
  | { kind: "unreadable" }
  | { kind: "found"; text: string };

/** What the pick flow does next (docs/spec.md §6, pick flow step 2). */
export type PickOutcome =
  /** No `zaloha.json`, or the same data: the folder becomes the Backup folder at once. */
  | { kind: "use-folder"; reason: "missing" | "same-content" }
  /** A different valid Backup and the app has Sessions: restore, overwrite or cancel. */
  | { kind: "choose"; backup: Doc }
  /**
   * A different valid Backup on a first run (no Sessions), or any valid one
   * while stored data is unreadable: restore or cancel, no overwrite.
   */
  | { kind: "restore-or-cancel"; backup: Doc }
  /**
   * A Backup from a newer app version: it can't be restored and mustn't be
   * overwritten. Also any unrestorable file while stored data is unreadable.
   */
  | { kind: "cancel-only"; message: string }
  /** Unreadable or not a valid Backup: overwrite or cancel, also on a first run. */
  | { kind: "overwrite-or-cancel"; message: string };

const UNREADABLE_FILE = "Soubor nejde přečíst.";

/**
 * Decides the pick flow's next step from the picked folder's `zaloha.json`
 * and the app's current document. `message` (Czech) is the reason a
 * Backup can't be restored, shown as `Zálohu nejde obnovit: <message>`.
 *
 * `current` is `null` while stored data is unreadable: there is nothing
 * readable to write to the folder, so a Backup there is never overwritten
 * (restore or cancel only) and a missing one is left missing.
 */
export function pickOutcome(file: FolderBackupFile, current: Doc | null, ctx: CommandContext): PickOutcome {
  if (file.kind === "missing") return { kind: "use-folder", reason: "missing" };
  const unrestorable = (message: string): PickOutcome =>
    current === null ? { kind: "cancel-only", message } : { kind: "overwrite-or-cancel", message };
  if (file.kind === "unreadable") return unrestorable(UNREADABLE_FILE);

  const loaded = loadDocument(file.text, ctx);
  if (!loaded.ok) {
    return loaded.reason === "newer-version" ? { kind: "cancel-only", message: loaded.message } : unrestorable(loaded.message);
  }
  if (current === null) return { kind: "restore-or-cancel", backup: loaded.doc };
  if (sameContent(loaded.doc, current)) return { kind: "use-folder", reason: "same-content" };
  return isFirstRun(current)
    ? { kind: "restore-or-cancel", backup: loaded.doc }
    : { kind: "choose", backup: loaded.doc };
}

/**
 * Which side of the choice panel gets the `novější` tag: the one with the
 * later `savedAt`. An unparseable `savedAt` counts as older; `null` when
 * neither is later.
 */
export function newerSide(backup: Doc, current: Doc): "backup" | "current" | null {
  const b = savedTime(backup);
  const c = savedTime(current);
  if (b > c) return "backup";
  if (c > b) return "current";
  return null;
}

function savedTime(doc: Doc): number {
  const time = Date.parse(doc.savedAt);
  return Number.isNaN(time) ? -Infinity : time;
}

/**
 * True when the document is still the default one (compared without
 * `savedAt`): replacing it loses nothing, so no pre-import copy is kept.
 */
export function nothingToLose(doc: Doc): boolean {
  return sameContent(doc, defaultDocument({ now: new Date(0), newId: () => "" }));
}

/**
 * Whether replacing the data (restore, "start empty") first writes a
 * pre-import copy of `text`: the current document's text, or the raw
 * stored text while it is unreadable (`null` when storage couldn't be read
 * at all). Unreadable text is always kept; the default document is not.
 */
export function preImportCopyNeeded(text: string | null): boolean {
  if (text === null) return false;
  const loaded = loadDocument(text, { now: new Date(0), newId: () => "" });
  return !loaded.ok || !nothingToLose(loaded.doc);
}

/** Same data, whenever it was saved: compared without `savedAt` and regardless of key order. */
function sameContent(a: Doc, b: Doc): boolean {
  return canonical({ ...a, savedAt: "" }) === canonical({ ...b, savedAt: "" });
}

/** JSON with object keys sorted; `undefined` properties dropped as in `JSON.stringify`. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (typeof inner !== "object" || inner === null || Array.isArray(inner)) return inner;
    const entries = Object.entries(inner as Record<string, unknown>).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
    return Object.fromEntries(entries);
  });
}
