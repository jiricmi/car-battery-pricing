// Month detail (docs/spec.md §5.2): full screen with a back arrow, the
// month's total split into Home and Public, its Sessions and "Vyúčtování".
import {
  formatCost,
  formatKwh,
  formatMonthTitle,
  monthDetail,
  type MonthDetail,
  type MonthSessionRow,
} from "../../core/index.ts";
import { h } from "../../app/dom.ts";
import { dock } from "../../app/dock.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { tag } from "../../app/tag.ts";
import { sessionEditorPage } from "./session-editor.ts";
import { kindTable, splitBar } from "./month-sums-view.ts";
import { statementButton } from "./statement-button.ts";

/** The detail of one "YYYY-MM" month; re-reads the document on every render. */
export function monthDetailPage(month: string): Page {
  return {
    render(ctx) {
      const detail = monthDetail(ctx.app.doc, month);
      return h(
        "section",
        {},
        pageHeader(ctx, formatMonthTitle(month)),
        h(
          "div",
          { class: "screen" },
          summaryCard(detail),
          sessionList(ctx, detail),
        ),
        statementBar(ctx, detail),
      );
    },
  };
}

/** "Vyúčtování" full width, in the dock; hidden when the month has no Sessions. */
function statementBar(ctx: ScreenContext, detail: MonthDetail): HTMLElement | null {
  if (detail.sessions.length === 0) return null;
  return dock(statementButton(ctx, detail.month));
}

/** "Celkem" (Month total), the month's kWh, the Home / Public split bar and table. */
function summaryCard(detail: MonthDetail): HTMLElement {
  return h(
    "div",
    { class: "month-summary" },
    h("p", { class: "month-summary__label" }, "Celkem"),
    h("p", { class: "month-summary__total" }, formatCost(detail.total)),
    h("p", { class: "month-summary__kwh" }, formatKwh(detail.kwh)),
    splitBar(detail),
    kindTable(detail),
  );
}

function sessionList(ctx: ScreenContext, detail: MonthDetail): HTMLElement {
  if (detail.sessions.length === 0) return h("p", { class: "screen__empty" }, "Měsíc nemá žádná nabíjení.");
  const onOpen = (row: MonthSessionRow): void => ctx.nav.push(sessionEditorPage(row.id));
  return h("ul", { class: "session-list" }, ...detail.sessions.map((row) => sessionRow(row, onOpen)));
}

/**
 * One Session, with a left stripe coloured by kind: date line and cost, the
 * detail line, note; tapping it calls `onOpen`.
 */
function sessionRow(row: MonthSessionRow, onOpen: (row: MonthSessionRow) => void): HTMLElement {
  const button = h(
    "button",
    { class: `session-row session-row--${row.kind}`, type: "button" },
    h(
      "span",
      { class: "session-row__head" },
      h("span", { class: "session-row__date" }, row.dateLine),
      row.edited ? tag("upraveno") : null,
      h("span", { class: "session-row__cost" }, row.costText),
    ),
    h("span", { class: "session-row__detail" }, row.detail),
    row.note ? h("span", { class: "session-row__note" }, row.note) : null,
  );
  button.addEventListener("click", () => onOpen(row));
  return h("li", {}, button);
}
