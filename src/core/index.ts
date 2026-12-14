// Public interface of the domain core. Screens, adapters and the app
// controller import from here only, never from the core's internal files.
export type { CommandContext } from "./context.ts";
export type { Car, Doc, Payment, Session, SessionMode, Settings } from "./doc.ts";
export { loadDocument, type LoadRejection, type LoadResult } from "./load.ts";
export { round2, roundToCzk } from "./money.ts";
export { parseDecimal } from "./parse.ts";
export { markSaved, serializeDocument } from "./serialize.ts";
