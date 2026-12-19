// Month detail (docs/spec.md §5.2): full screen with a back arrow, the
// month's total and Sessions.
import {
  formatCost,
  formatDay,
  formatKwh,
  formatMonth,
  formatPricePerKwh,
  monthDetail,
  type MonthDetail,
  type MonthSessionRow,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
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

/** "Celkem" (Month total) and the month's kWh. */
function summaryCard(detail: MonthDetail): HTMLElement {
  return h(
    "div",
    { class: "card month-summary" },
    h("p", { class: "month-summary__label" }, "Celkem"),
    h("p", { class: "month-summary__total" }, formatCost(detail.total)),
    h("p", { class: "month-summary__kwh" }, formatKwh(detail.kwh)),
  );
}

function sessionList(ctx: ScreenContext, detail: MonthDetail): HTMLElement {
  if (detail.sessions.length === 0) return h("p", { class: "screen__empty" }, "Měsíc nemá žádná nabíjení.");
  const onOpen = (row: MonthSessionRow): void => ctx.nav.push(sessionEditorPage(row.id));
  return h("ul", { class: "session-list" }, ...detail.sessions.map((row) => sessionRow(row, onOpen)));
}

/** One Session: date, Car, inputs, `kWh × price = cost`, note; tapping it calls `onOpen`. */
function sessionRow(row: MonthSessionRow, onOpen: (row: MonthSessionRow) => void): HTMLElement {
  const button = h(
    "button",
    { class: "session-row session-row--button", type: "button" },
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
  );
  button.addEventListener("click", () => onOpen(row));
  return h("li", {}, button);
}
