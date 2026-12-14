import { rejected, type Command } from "../command.ts";
import { loadDocument } from "../load.ts";

export type RestoreBackupInput = {
  /** The picked Backup file's text, as read. */
  text: string;
};

/**
 * Replaces the whole document with the Backup (parsed and migrated like
 * stored data). Never merges: nothing of the current document is kept.
 */
export const restoreBackup: Command<RestoreBackupInput> = (_doc, input, ctx) => {
  const loaded = loadDocument(input.text, ctx);
  if (!loaded.ok) return rejected(loaded.message);
  return { ok: true, doc: loaded.doc };
};
