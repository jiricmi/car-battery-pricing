import { rejected, type Command } from "../command.ts";
import { monthStatus } from "../month-overview.ts";
import { monthTotal } from "../months.ts";
import { paymentDateError } from "../payment-date.ts";

export type SettlePaymentInput = {
  /** "YYYY-MM". */
  month: string;
  /** "YYYY-MM-DD", today unless the user changes it. */
  date: string;
};

/**
 * "Vyrovnat" on a `Doplatit` month: the Payment now covers the current
 * Month total and is dated `date`. An overpaid month needs no action.
 */
export const settlePayment: Command<SettlePaymentInput> = (doc, input, ctx) => {
  const status = monthStatus(doc, input.month);
  if (status.kind === "unpaid") return rejected("Měsíc nemá platbu.");
  if (status.kind !== "underpaid") return rejected("Měsíc nemá co doplatit.");
  const dateError = paymentDateError(input.date, ctx.now);
  if (dateError) return rejected(dateError);

  const settled = { month: input.month, date: input.date, amount: monthTotal(doc, input.month) };
  return {
    ok: true,
    doc: { ...doc, payments: doc.payments.map((payment) => (payment === status.payment ? settled : payment)) },
  };
};
