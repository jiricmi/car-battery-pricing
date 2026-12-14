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

// Restore from a Backup
export { backupSummary, isFirstRun, type BackupSummary } from "./backup-summary.ts";

// Commands
export type { Command, CommandResult } from "./command.ts";
export { setPrice, type SetPriceInput } from "./commands/set-price.ts";
export { logSession, type LogSessionInput } from "./commands/log-session.ts";
export { restoreBackup, type RestoreBackupInput } from "./commands/restore-backup.ts";
export { startEmpty } from "./commands/start-empty.ts";
export { addCar, type AddCarInput } from "./commands/add-car.ts";
export { editCar, type EditCarInput } from "./commands/edit-car.ts";
export { deleteCar, type DeleteCarInput } from "./commands/delete-car.ts";

// Sessions
export {
  calculateSession,
  PRICE_NOT_SET,
  sessionCost,
  type SessionCalculation,
  type SessionInputs,
  type SessionModeFields,
  type SessionRates,
} from "./session-calc.ts";
export { defaultCarId } from "./default-car.ts";

// Cars
export { carUsage, lastUsedCarId, type CarUsage } from "./default-car.ts";
export type { CarFieldsInput } from "./car-fields.ts";

// Months
export {
  currentMonth,
  localDate,
  monthKwh,
  monthOf,
  monthTotal,
  sessionDateError,
  sessionMonth,
  sessionsInMonth,
} from "./months.ts";

// Numbers and money
export { formatCost, formatCzk, formatDecimal, formatKwh, formatPricePerKwh } from "./format.ts";
export { round2, roundToCzk } from "./money.ts";
export { parseDecimal } from "./parse.ts";

// Invoice price calculator
export {
  invoicePrice,
  type InvoicePriceInput,
  type InvoicePriceResult,
} from "./invoice-price.ts";
