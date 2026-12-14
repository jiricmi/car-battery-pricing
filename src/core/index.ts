// Public interface of the domain core. Screens, adapters and the app
// controller import from here only, never from the core's internal files.

// Document lifecycle
export type { CommandContext } from "./context.ts";
export type { Car, Doc, Payment, Session, SessionMode, Settings } from "./doc.ts";
export { loadDocument, type LoadRejection, type LoadResult } from "./load.ts";
export { markSaved, serializeDocument } from "./serialize.ts";

// Backup files
export {
  automaticBackupFiles,
  BACKUP_FOLDER,
  preImportBackupFile,
  sharedBackupFile,
} from "./backup-files.ts";

// Commands
export type { Command, CommandResult } from "./command.ts";
export { setPrice, type SetPriceInput } from "./commands/set-price.ts";

// Numbers and money
export { formatDecimal, formatPricePerKwh } from "./format.ts";
export { round2, roundToCzk } from "./money.ts";
export { parseDecimal } from "./parse.ts";

// Invoice price calculator
export {
  invoicePrice,
  type InvoicePriceInput,
  type InvoicePriceResult,
} from "./invoice-price.ts";
