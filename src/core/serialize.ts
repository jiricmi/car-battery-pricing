import type { Doc } from "./doc.ts";

/** The text written to storage and to Backup files; `loadDocument` reads it back. */
export function serializeDocument(doc: Doc): string {
  return JSON.stringify(doc, null, 2);
}

/** Stamps the time of the write into `savedAt`, right before persisting. */
export function markSaved(doc: Doc, now: Date): Doc {
  return { ...doc, savedAt: now.toISOString() };
}
