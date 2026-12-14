import { rejected, type Command } from "../command.ts";
import { monthPayment } from "../month-overview.ts";

export type CancelPaymentInput = {
  /** "YYYY-MM". */
  month: string;
};

/** Deletes the month's Payment ("Zrušit platbu"); the month is unpaid again. */
export const cancelPayment: Command<CancelPaymentInput> = (doc, input) => {
  if (!monthPayment(doc, input.month)) return rejected("Měsíc nemá platbu.");
  return { ok: true, doc: { ...doc, payments: doc.payments.filter((payment) => payment.month !== input.month) } };
};
