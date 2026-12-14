import type { Command } from "../command.ts";
import { defaultDocument } from "../load.ts";

/**
 * Replaces everything with the default document of a first run. The way
 * out of unreadable stored data when there is no Backup to restore.
 */
export const startEmpty: Command<void> = (_doc, _input, ctx) => ({ ok: true, doc: defaultDocument(ctx) });
