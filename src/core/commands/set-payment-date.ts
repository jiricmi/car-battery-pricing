import { rejected, type Command } from "../command.ts";
import { monthPayment } from "../month-overview.ts";
import { paymentDateError } from "../payment-date.ts";

export type SetPaymentDateInput = {
  /** "YYYY-MM". */
  month: string;
  /** "YYYY-MM-DD" from the date field. */
  date: string;
};

/** Changes the date of the month's Payment; the amount paid stays. */
export const setPaymentDate: Command<SetPaymentDateInput> = (doc, input, ctx) => {
  const payment = monthPayment(doc, input.month);
  if (!payment) return rejected("Měsíc nemá platbu.");
  const dateError = paymentDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const changed = { ...payment, date: input.date };
  return { ok: true, doc: { ...doc, payments: doc.payments.map((p) => (p === payment ? changed : p)) } };
};
