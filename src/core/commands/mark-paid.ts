import { rejected, type Command } from "../command.ts";
import { monthPayment } from "../month-overview.ts";
import { monthTotal, sessionsInMonth } from "../months.ts";
import { paymentDateError } from "../payment-date.ts";

export type MarkPaidInput = {
  /** "YYYY-MM". */
  month: string;
  /** "YYYY-MM-DD" from the date field (default today). */
  date: string;
};

/** Records the month's Payment: paid on `date`, amount = the current Month total. */
export const markPaid: Command<MarkPaidInput> = (doc, input, ctx) => {
  if (sessionsInMonth(doc, input.month).length === 0) return rejected("Měsíc nemá žádná nabíjení.");
  if (monthPayment(doc, input.month)) return rejected("Měsíc už je zaplacený.");
  const dateError = paymentDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const payment = { month: input.month, date: input.date, amount: monthTotal(doc, input.month) };
  return { ok: true, doc: { ...doc, payments: [...doc.payments, payment] } };
};
