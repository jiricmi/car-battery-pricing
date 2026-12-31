// Month detail (docs/spec.md §5.2): full screen with a back arrow, the
// month's total split into Home and Public, its Sessions and "Vyúčtování".
import {
  formatMonthTitle,
  monthDetail,
  type MonthDetail,
  type MonthSessionRow,
} from "../../core/index.ts";
import { amount } from "../../app/amount.ts";
import { h } from "../../app/dom.ts";
import { dock } from "../../app/dock.ts";
import { icon } from "../../app/icon.ts";
import { pageHeader } from "../../app/page-header.ts";
import type { Page, ScreenContext } from "../../app/screen.ts";
import { estimateMark, tag } from "../../app/tag.ts";
import { KIND_ICONS } from "../session-switches.ts";
import { sessionEditorPage } from "./session-editor.ts";
import { monthSummary } from "./month-sums-view.ts";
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
          summary(detail),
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

/** The summary of the current month in Měsíce, titled "Celkem". */
function summary(detail: MonthDetail): HTMLElement {
  return h("div", { class: "month-detail__summary" }, monthSummary("Celkem", detail, "Měsíc nemá žádná nabíjení."));
}

function sessionList(ctx: ScreenContext, detail: MonthDetail): HTMLElement | null {
  if (detail.sessions.length === 0) return null;
  const onOpen = (row: MonthSessionRow): void => ctx.nav.push(sessionEditorPage(row.id));
  return h("ul", { class: "session-list" }, ...detail.sessions.map((row) => sessionRow(row, onOpen)));
}

/**
 * One Session: a square in the kind's colour with its icon, the date line with
 * its marks and the cost, the Place, the detail line, the note; tapping it
 * calls `onOpen`.
 */
function sessionRow(row: MonthSessionRow, onOpen: (row: MonthSessionRow) => void): HTMLElement {
  const button = h(
    "button",
    { class: `session-row session-row--${row.kind}`, type: "button" },
    h("span", { class: "session-row__icon" }, icon(KIND_ICONS[row.kind], 20)),
    h(
      "span",
      { class: "session-row__body" },
      h(
        "span",
        { class: "session-row__head" },
        h(
          "span",
          { class: "session-row__date" },
          // Next to a long cost it breaks only between these.
          h("span", {}, `${row.day} ·`),
          " ",
          h("span", {}, row.kindText),
          row.edited ? " " : null,
          row.edited ? tag("upraveno") : null,
          row.estimate ? " " : null,
          row.estimate ? estimateMark() : null,
        ),
        amount(row.costText),
      ),
      row.place ? h("span", { class: "session-row__place" }, row.place) : null,
      h("span", { class: "session-row__detail" }, keepUnits(row.detail)),
      row.note ? h("span", { class: "session-row__note" }, row.note) : null,
    ),
  );
  button.addEventListener("click", () => onOpen(row));
  return h("li", {}, button);
}

/** No line break between a number and its unit. */
function keepUnits(text: string): string {
  return text.replace(/ (?=(Kč|kWh|kW|%))/g, "\u00a0");
}
