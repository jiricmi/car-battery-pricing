import { CURRENT_SCHEMA_VERSION } from "./doc.ts";

/** A parsed but not yet validated document. */
export type RawDoc = Record<string, unknown>;

/**
 * Migration steps: `MIGRATIONS[n]` turns a version `n` document into a
 * version `n + 1` one (and sets `schemaVersion` to `n + 1`). Empty while the
 * app is on v1. When bumping `CURRENT_SCHEMA_VERSION`, add the step for the
 * previous version here; never edit or remove an existing step.
 */
const MIGRATIONS: Record<number, (doc: RawDoc) => RawDoc> = {};

export type MigrationResult =
  | { ok: true; doc: RawDoc }
  | { ok: false; reason: "newer-version" | "invalid-data" };

/** Runs the chain from the document's `schemaVersion` up to the current one. */
export function migrateToCurrent(doc: RawDoc): MigrationResult {
  let version = doc.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, reason: "invalid-data" };
  }
  if (version > CURRENT_SCHEMA_VERSION) return { ok: false, reason: "newer-version" };

  let current = doc;
  while (version < CURRENT_SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) return { ok: false, reason: "invalid-data" };
    current = step(current);
    version += 1;
  }
  return { ok: true, doc: current };
}
