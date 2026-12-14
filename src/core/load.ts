import type { CommandContext } from "./context.ts";
import { CURRENT_SCHEMA_VERSION, DOC_FORMAT, type Doc } from "./doc.ts";
import { migrateToCurrent } from "./migrations.ts";
import { validateDocument } from "./validate.ts";

export type LoadRejection = "invalid-json" | "wrong-format" | "newer-version" | "invalid-data";

export type LoadResult =
  /** `empty`: storage held nothing, so this is the default document. */
  | { ok: true; doc: Doc; empty: boolean }
  /** The data is unreadable; `message` is Czech and user-facing. */
  | { ok: false; reason: LoadRejection; message: string };

/** The one Car of a first run, without its ID. */
export const DEFAULT_CAR = { name: "Moje auto", cap: 77, loss: 12 } as const;

/** The document a first run starts with (docs/spec.md §3). */
export function defaultDocument(ctx: CommandContext): Doc {
  return {
    format: DOC_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    savedAt: ctx.now.toISOString(),
    settings: { price: null },
    cars: [{ id: ctx.newId(), ...DEFAULT_CAR }],
    sessions: [],
    payments: [],
  };
}

/**
 * True on a first run (docs/spec.md §5.1): nothing logged or paid yet, so
 * Zápis offers restoring from a Backup. Setting the price or editing Cars
 * doesn't end it.
 */
export function isFirstRun(doc: Doc): boolean {
  return doc.sessions.length === 0 && doc.payments.length === 0;
}

/**
 * Loads the document from raw stored text or a Backup file. Empty storage
 * (`raw` is `null`) gives the default document with `empty: true`.
 * Unreadable data is never replaced by a default document.
 */
export function loadDocument(raw: string | null, ctx: CommandContext): LoadResult {
  if (raw === null) return { ok: true, doc: defaultDocument(ctx), empty: true };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return reject("invalid-json");
  }
  if (!isRecord(parsed) || parsed.format !== DOC_FORMAT) return reject("wrong-format");

  const migrated = migrateToCurrent(parsed);
  if (!migrated.ok) return reject(migrated.reason);
  const doc = validateDocument(migrated.doc);
  if (!doc) return reject("invalid-data");
  return { ok: true, doc, empty: false };
}

const MESSAGES: Record<LoadRejection, string> = {
  "invalid-json": "Data nejsou platný JSON.",
  "wrong-format": "Nejde o data aplikace Nabíjení.",
  "newer-version": "Záloha je z novější verze aplikace",
  "invalid-data": "Data jsou poškozená.",
};

function reject(reason: LoadRejection): LoadResult {
  return { ok: false, reason, message: MESSAGES[reason] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
