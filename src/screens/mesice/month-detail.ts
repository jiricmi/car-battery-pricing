// Month detail (docs/spec.md §5.2): full screen with a back arrow, the
// month's Sessions and its Payment.
import {
  cancelPayment,
  formatCost,
  formatCzk,
  formatDay,
  formatKwh,
  formatMonth,
  formatPricePerKwh,
  localDate,
  markPaid,
  monthDetail,
  monthStatusLabel,
  setPaymentDate,
  settlePayment,
  type MonthDetail,
  type MonthSessionRow,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { showToast } from "../../app/toast.ts";
import { twoStepButton } from "../../app/two-step-button.ts";
import { capitalize } from "./capitalize.ts";
import { sessionEditorPage } from "./session-editor.ts";
import { statementButton } from "./statement-button.ts";

/** The detail of one "YYYY-MM" month; re-reads the document on every render. */
export function monthDetailPage(month: string): Page {
  return {
    render(ctx) {
      const detail = monthDetail(ctx.app.doc, month);
      return h(
        "section",
        { class: "month-detail" },
        pageHeader(ctx, capitalize(formatMonth(month)), ...headerActions(ctx, detail)),
        h(
          "div",
          { class: "month-detail__body" },
          summaryCard(detail),
          paymentCard(ctx, detail),
          sessionList(ctx, detail),
        ),
      );
    },
  };
}

/** Actions in the page header: "Vyúčtování", hidden when the month has no Sessions. */
function headerActions(ctx: ScreenContext, detail: MonthDetail): HTMLElement[] {
  return detail.sessions.length > 0 ? [statementButton(ctx, detail.month)] : [];
}

/** "K úhradě" and the month's kWh. */
function summaryCard(detail: MonthDetail): HTMLElement {
  return h(
    "div",
    { class: "card month-summary" },
    h("p", { class: "month-summary__label" }, "K úhradě"),
    h("p", { class: "month-summary__total" }, formatCzk(detail.total)),
    h("p", { class: "month-summary__kwh" }, formatKwh(detail.kwh)),
  );
}

/** Marking the month paid, or its Payment with the date and "Zrušit platbu". */
function paymentCard(ctx: ScreenContext, detail: MonthDetail): HTMLElement | null {
  const { status } = detail;
  if (status.kind === "unpaid") return detail.canMarkPaid ? markPaidForm(ctx, detail) : null;

  const { payment } = status;
  const date = dateInput("payment-date", payment.date, ctx);
  date.addEventListener("change", async () => {
    if (date.value === payment.date) return;
    const result = await ctx.app.apply(setPaymentDate, { month: detail.month, date: date.value });
    if (result.ok) showToast("Datum platby změněno");
    else {
      showToast(result.error, "error");
      date.value = payment.date;
    }
  });

  const cancel = twoStepButton({
    label: "Zrušit platbu",
    className: "month-payment__cancel",
    onConfirm: async () => {
      const result = await ctx.app.apply(cancelPayment, { month: detail.month });
      showToast(result.ok ? "Platba zrušena" : result.error, result.ok ? "info" : "error");
    },
  });

  return h(
    "div",
    { class: "card month-payment" },
    h("p", { class: "month-payment__paid" }, `Zaplaceno ${formatDay(payment.date)}: ${formatCzk(payment.amount)}`),
    // The difference after the month changed since paying (Doplatit / Přeplaceno).
    status.kind === "paid"
      ? null
      : h("p", { class: `month-status month-status--${status.kind}` }, monthStatusLabel(status)),
    field("payment-date", "Datum platby", date),
    status.kind === "underpaid" ? settleButton(ctx, detail) : null,
    cancel,
  );
}

function markPaidForm(ctx: ScreenContext, detail: MonthDetail): HTMLElement {
  const date = dateInput("mark-paid-date", localDate(ctx.app.context().now), ctx);
  const submit = h("button", { class: "button button--primary", type: "submit" }, "Označit jako zaplacené");
  const form = h(
    "form",
    { class: "card month-payment", novalidate: true },
    field("mark-paid-date", "Datum platby", date),
    submit,
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submit.disabled = true;
    const result = await ctx.app.apply(markPaid, { month: detail.month, date: date.value });
    submit.disabled = false;
    if (result.ok) showToast(`Zaplaceno: ${formatCzk(detail.total)}`);
    else showToast(result.error, "error");
  });
  return form;
}

/**
 * "Vyrovnat" (only on Doplatit): the Payment takes the current Month total
 * and today's date, which stays editable in the date field above.
 */
function settleButton(ctx: ScreenContext, detail: MonthDetail): HTMLElement {
  const button = h("button", { class: "button button--primary", type: "button" }, "Vyrovnat");
  button.addEventListener("click", async () => {
    button.disabled = true;
    const today = localDate(ctx.app.context().now);
    const result = await ctx.app.apply(settlePayment, { month: detail.month, date: today });
    button.disabled = false;
    showToast(result.ok ? `Vyrovnáno: ${formatCzk(detail.total)}` : result.error, result.ok ? "info" : "error");
  });
  return button;
}

function sessionList(ctx: ScreenContext, detail: MonthDetail): HTMLElement {
  if (detail.sessions.length === 0) return h("p", { class: "screen__empty" }, "Měsíc nemá žádná nabíjení.");
  const onOpen = (row: MonthSessionRow): void => ctx.nav.push(sessionEditorPage(row.id));
  return h("ul", { class: "session-list" }, ...detail.sessions.map((row) => sessionRow(row, onOpen)));
}

/** One Session: date, Car, inputs, `kWh × price = cost`, note. Tappable when `onOpen` is given. */
function sessionRow(row: MonthSessionRow, onOpen?: (row: MonthSessionRow) => void): HTMLElement {
  const content: (HTMLElement | null)[] = [
    h(
      "span",
      { class: "session-row__head" },
      h("span", { class: "session-row__date" }, formatDay(row.date)),
      h("span", { class: "session-row__car" }, row.carName),
      row.edited ? h("span", { class: "session-row__edited" }, "upraveno") : null,
    ),
    row.detail ? h("span", { class: "session-row__detail" }, row.detail) : null,
    h(
      "span",
      { class: "session-row__cost" },
      `${formatKwh(row.kwh)} × ${formatPricePerKwh(row.price)} = ${formatCost(row.cost)}`,
    ),
    row.note ? h("span", { class: "session-row__note" }, row.note) : null,
  ];
  if (!onOpen) return h("li", { class: "session-row" }, ...content);

  const button = h("button", { class: "session-row session-row--button", type: "button" }, ...content);
  button.addEventListener("click", () => onOpen(row));
  return h("li", {}, button);
}

function dateInput(id: string, value: string, ctx: ScreenContext): HTMLInputElement {
  return h("input", {
    class: "field__input",
    id,
    type: "date",
    value,
    max: localDate(ctx.app.context().now),
  });
}

function field(id: string, label: string, input: HTMLElement): HTMLElement {
  return h("div", { class: "field" }, h("label", { class: "field__label", for: id }, label), input);
}
