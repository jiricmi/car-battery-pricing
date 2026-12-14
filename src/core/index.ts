// Public interface of the domain core. Screens, adapters and the app
// controller import from here only, never from the core's internal files.

// Document lifecycle
export type { CommandContext } from "./context.ts";
export type { Car, Doc, Payment, Session, SessionMode, Settings } from "./doc.ts";
export { isFirstRun, loadDocument, type LoadRejection, type LoadResult } from "./load.ts";
export { markSaved, serializeDocument } from "./serialize.ts";

// Backup files
export {
  automaticBackupFiles,
  BACKUP_FOLDER,
  preImportBackupFile,
  sharedBackupFile,
} from "./backup-files.ts";

// Restore from a Backup
export { backupSummary, type BackupSummary } from "./backup-summary.ts";

// Commands
export type { Command, CommandResult } from "./command.ts";
export { setPrice, type SetPriceInput } from "./commands/set-price.ts";
export { logSession, type LogSessionInput } from "./commands/log-session.ts";
export { markPaid, type MarkPaidInput } from "./commands/mark-paid.ts";
export { cancelPayment, type CancelPaymentInput } from "./commands/cancel-payment.ts";
export { setPaymentDate, type SetPaymentDateInput } from "./commands/set-payment-date.ts";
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
export { logPreview, logSessionInput, type LogDraft, type LogPreview } from "./log-preview.ts";

// Session editor
export { editSession, type EditSessionInput } from "./commands/edit-session.ts";
export { deleteSession, type DeleteSessionInput } from "./commands/delete-session.ts";
export { settlePayment, type SettlePaymentInput } from "./commands/settle-payment.ts";
export {
  editSessionInput,
  sessionEditDraft,
  withDraftCar,
  withDraftMode,
  type SessionEditDraft,
} from "./session-edit-draft.ts";
export { sessionEditImpact, type MonthImpact, type SessionEditImpact } from "./session-edit-impact.ts";

// Cars
export { carUsage, type CarUsage } from "./cars.ts";
export { lastUsedCarId } from "./default-car.ts";
export type { CarFieldsInput } from "./car-fields.ts";

// Dates and months
export { currentMonth, localDate, monthOf } from "./dates.ts";
export { monthKwh, monthTotal, sessionMonth, sessionsInMonth } from "./months.ts";

// Měsíce: month list, status, Outstanding
export {
  listedMonths,
  listMonths,
  monthDifference,
  monthPayment,
  monthStatus,
  outstanding,
  type MonthStatus,
  type MonthSummary,
} from "./month-overview.ts";
export {
  monthDetail,
  monthSessionsInOrder,
  type MonthDetail,
  type MonthSessionRow,
} from "./month-detail.ts";
export {
  formatDay,
  formatMonth,
  formatSessionInputs,
  monthStatusLabel,
  SESSION_MODES,
} from "./month-format.ts";

// Statement CSV (Vyúčtování)
export { statement, type Statement } from "./statement.ts";

// Numbers and money
export {
  formatCost,
  formatCzk,
  formatDateTime,
  formatDecimal,
  formatKwh,
  formatPricePerKwh,
  formatTyped,
  formatUpTo2Decimals,
} from "./format.ts";
export { round2, roundToCzk } from "./money.ts";
export { parseDecimal } from "./parse.ts";

// Invoice price calculator
export {
  invoicePrice,
  type InvoicePriceInput,
  type InvoicePriceResult,
} from "./invoice-price.ts";
