// Public interface of the domain core. Screens, adapters and the app
// controller import from here only, never from the core's internal files.
// Export only what they (or the core's tests) use; command input types
// stay exported as part of each command's contract.

// Document lifecycle
export type { CommandContext } from "./context.ts";
export type { Battery, Doc, PriceBand, PriceList, PublicPricing, Session, SessionKind, SessionMode } from "./doc.ts";
export { isFirstRun, loadDocument } from "./load.ts";
export { markSaved, serializeDocument } from "./serialize.ts";

// Backup files
export {
  automaticBackupFiles,
  DEFAULT_BACKUP_FOLDER,
  LATEST_BACKUP_FILE,
  preImportBackupFile,
  sharedBackupFile,
} from "./backup-files.ts";
export {
  backupFolderView,
  newerSide,
  nothingToLose,
  pickOutcome,
  preImportCopyNeeded,
  type BackupFolderView,
  type FolderBackupFile,
  type PickedBackupFolder,
  type PickOutcome,
} from "./backup-folder.ts";
export {
  BACKUP_FAILURE_KINDS,
  backupStatusAfter,
  backupStatusAfterCheck,
  backupStatusView,
  type BackupAttempt,
  type BackupFailureKind,
  type BackupStatus,
  type BackupStatusView,
} from "./backup-status.ts";

// Restore from a Backup
export { backupSummary, type BackupSummary } from "./backup-summary.ts";

// Commands
export type { Command, CommandResult } from "./command.ts";
export {
  homeChargingToast,
  invalidHomeCharging,
  saveHomeCharging,
  type SaveHomeChargingInput,
} from "./commands/save-home-charging.ts";
export { logSession, type LogSessionInput } from "./commands/log-session.ts";
export { pickPlan, type PickPlanInput } from "./commands/pick-plan.ts";
export { addPriceList } from "./commands/add-price-list.ts";
export { deleteOwnPriceList } from "./commands/delete-own-price-list.ts";
export { editPriceList } from "./commands/edit-price-list.ts";
export { restoreBackup, type RestoreBackupInput } from "./commands/restore-backup.ts";
export { startEmpty } from "./commands/start-empty.ts";

// Sessions
export { calculateSession, PRICE_NOT_SET, sessionCost, type HomeField, type PublicInputs, type SessionInputs } from "./session-calc.ts";
export { loggedToast, logPreview, logSessionInput, type LogDraft, type PreviewField, type SessionPreview } from "./log-preview.ts";
export { emptyPublicDetails, isPickedRatedPower, RATED_POWER_PICKS, type PublicDetailsDraft } from "./public-details.ts";
export { matchingKey, sameByMatching } from "./matching.ts";
export { operatorGroups, type OperatorGroups, type OperatorOption } from "./operators.ts";
export { isPickedOperator, operatorPicker, type OperatorPicker } from "./operator-picker.ts";
export { placeSuggestions, prefillFromPlace } from "./places.ts";

// Price lists and Estimates
export { bandCards, editedPublicSession, type BandCard, type BandCards } from "./band-cards.ts";
export {
  operatorPage,
  operatorPriceListRows,
  type OperatorPage,
  type OperatorPriceListRow,
  type PriceListVersion,
} from "./operator-price-lists.ts";
export { operatorRates, operatorsWithPriceList, type BandRate, type OperatorRates } from "./operator-rates.ts";
export { estimateCalculation, idleField, type EstimateCalculation, type IdleField } from "./estimate-form.ts";
export {
  invalidTerms,
  isPriceListStartValid,
  newPriceListDraft,
  priceListDraft,
  type PriceBandDraft,
  type PriceListDraft,
} from "./own-price-lists.ts";
export { priceListName } from "./price-list-format.ts";
export { bundledPriceLists, DEFAULT_PLANS, type PriceListId } from "./price-lists.ts";

// Reading a Receipt
export type { ReceiptText } from "./receipt/layout.ts";
export { readReceipt, RECEIPT_FIELDS, type ReceiptField } from "./receipt/read-receipt.ts";
export {
  fillFromReceipt,
  receiptFailureText,
  takeOffered,
  withReceiptDraftEdit,
  type ReceiptDraft,
  type ReceiptNote,
} from "./receipt/fill-from-receipt.ts";

// Session editor
export { editSession, type EditSessionInput } from "./commands/edit-session.ts";
export { deleteSession, type DeleteSessionInput } from "./commands/delete-session.ts";
export {
  draftNotes,
  editSessionInput,
  sessionEditDraft,
  withDraftEdit,
  withDraftField,
  withDraftKind,
  withDraftMode,
  type DraftNotes,
  type SessionEditDraft,
} from "./session-edit-draft.ts";
export {
  editedToast,
  formatCostChange,
  previousCostText,
  sessionEditImpact,
  type MonthImpact,
  type SessionEditImpact,
} from "./session-edit-impact.ts";
export { editPreview } from "./session-edit-preview.ts";

// Dates and months
export { currentMonth, localDate } from "./dates.ts";
export { sessionMonth, sessionsInMonth } from "./months.ts";

// Měsíce: month list and month detail
export { monthSplit, monthSums, type KindSum, type MonthSums } from "./month-sums.ts";
export { listMonths, type MonthList, type MonthSummary } from "./month-overview.ts";
export { monthDetail, type MonthDetail, type MonthSessionRow } from "./month-detail.ts";
export {
  ESTIMATE_MARK,
  formatMonth,
  formatMonthTitle,
  formatPreviewCost,
  SESSION_KIND_IN_TEXT,
  SESSION_KINDS,
  SESSION_MODES,
} from "./month-format.ts";

// Statement CSV (Vyúčtování)
export { statement, type Statement } from "./statement.ts";

// Cell bar
export { barCells, type BarLabel, type BarSegment } from "./cell-bar.ts";

// Charging intro
export { playsIntro, type LastIntro } from "./intro.ts";

// Numbers and money
export {
  formatCost,
  formatDateTime,
  formatDay,
  formatDecimal,
  formatKwh,
  formatPower,
  formatPricePerKwh,
  formatTyped,
  formatUpTo2Decimals,
} from "./format.ts";
export { round2 } from "./money.ts";
export { parseDecimal } from "./parse.ts";

// About the app
export { aboutLine, APP_AUTHOR, APP_NAME, type AppVersion } from "./about.ts";
