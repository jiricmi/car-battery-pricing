import { describe, expect, it } from "vitest";
import {
  listMonths,
  loadDocument,
  logSession,
  formatCost,
  formatDay,
  formatMonth,
  monthDetail,
  serializeDocument,
  setPrice,
  type CommandContext,
  type CommandResult,
  type Doc,
  type LogSessionInput,
} from "./index.ts";

/** Evening of 14 Dec 2026 in local time, so "today" is 2026-12-14 in any time zone. */
function testContext(now = new Date(2026, 11, 14, 21, 15)): CommandContext {
  return { now, newId: () => `id-${++idCounter}` };
}
let idCounter = 0;

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

/** The default document ("Moje auto", 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return apply(setPrice(loaded.doc, { price }, testContext()));
}

/** Logs a Odečet Session of `kwh` on `date` at the document's current price. */
function logKwh(doc: Doc, date: string, kwh: string, ctx = testContext()): Doc {
  return apply(logSession(doc, { date, carId: doc.cars[0]!.id, note: "", inputs: { mode: "kwh", kwh } }, ctx));
}

/** `doc` as if loaded from a v1 document that also holds `payments`. */
function withPayments(doc: Doc, payments: unknown[]): Doc {
  const loaded = loadDocument(JSON.stringify({ ...JSON.parse(serializeDocument(doc)), payments }), testContext());
  if (!loaded.ok) throw new Error(`document rejected: ${loaded.message}`);
  return loaded.doc;
}

describe("month list", () => {
  it("is empty without Sessions", () => {
    expect(listMonths(docWithPrice())).toEqual([]);
  });

  it("lists every month with Sessions once, newest first, whatever order they were logged in", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-10-15", "10");
    doc = logKwh(doc, "2026-12-01", "10");
    doc = logKwh(doc, "2025-12-31", "10");
    doc = logKwh(doc, "2026-10-01", "10");

    expect(listMonths(doc).map((row) => row.month)).toEqual(["2026-12", "2026-10", "2025-12"]);
  });

  it("ignores stored Payments: a month with only a Payment isn't listed", () => {
    const doc = withPayments(logKwh(docWithPrice("4,03"), "2026-11-10", "10"), [
      { month: "2026-09", date: "2026-10-01", amount: 120 },
    ]);

    expect(listMonths(doc).map((row) => row.month)).toEqual(["2026-11"]);
  });
});

describe("Month total (spec case 13)", () => {
  it("sums two Sessions of 25,93 kWh at 4,03 (104,4979 each) exactly, rounded only for display: 209,00 Kč", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-11-02", "25,93");
    doc = logKwh(doc, "2026-11-20", "25,93");

    const [november] = listMonths(doc);

    expect(november).toEqual({ month: "2026-11", kwh: 51.86, total: expect.closeTo(208.9958, 9) });
    expect(formatCost(november!.total)).toBe("209,00 Kč");
  });

  it("shows a single Session of 208,5122 Kč as 208,51 Kč, not whole CZK", () => {
    const doc = logKwh(docWithPrice("4,03"), "2026-11-30", "51,74");

    expect(formatCost(listMonths(doc)[0]!.total)).toBe("208,51 Kč");
  });
});

describe("month detail", () => {
  /** Logs a Session at `loggedAt`, which becomes its `created`. */
  function log(doc: Doc, loggedAt: Date, input: Omit<LogSessionInput, "carId">): Doc {
    return apply(logSession(doc, { ...input, carId: doc.cars[0]!.id }, testContext(loggedAt)));
  }

  it("lists the month's Sessions by date, then by when they were logged, with their display details", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, new Date(2026, 11, 2, 8), { date: "2026-11-30", note: "přes noc", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = log(doc, new Date(2026, 11, 1, 9), { date: "2026-11-30", note: "", inputs: { mode: "meter", start: "1250,5", end: "1268,9" } });
    doc = log(doc, new Date(2026, 11, 3, 9), { date: "2026-11-02", note: "", inputs: { mode: "kwh", kwh: "12,5" } });
    doc = log(doc, new Date(2026, 11, 3, 9), { date: "2026-12-01", note: "jiný měsíc", inputs: { mode: "kwh", kwh: "1" } });

    const detail = monthDetail(doc, "2026-11");

    expect(detail.sessions.map(({ id: _id, session: _session, ...row }) => row)).toEqual([
      { date: "2026-11-02", carName: "Moje auto", mode: "kwh", detail: "", kwh: 12.5, price: 4.03, cost: expect.closeTo(50.375, 9), note: "", edited: false },
      { date: "2026-11-30", carName: "Moje auto", mode: "meter", detail: "1250,5 → 1268,9", kwh: 18.4, price: 4.03, cost: expect.closeTo(74.152, 9), note: "", edited: false },
      { date: "2026-11-30", carName: "Moje auto", mode: "pct", detail: "20 → 80 %", kwh: 51.74, price: 4.03, cost: expect.closeTo(208.5122, 9), note: "přes noc", edited: false },
    ]);
    expect(detail).toEqual({ month: "2026-11", sessions: expect.any(Array), kwh: 82.64, total: expect.closeTo(333.0392, 9) });
  });
});

describe("Czech month and day display", () => {
  it.each([
    ["2026-01", "leden 2026"],
    ["2026-11", "listopad 2026"],
    ["2026-12", "prosinec 2026"],
  ])("shows %s as %s", (month, label) => {
    expect(formatMonth(month)).toBe(label);
  });

  it("shows a day as 5. 12. 2026", () => {
    expect(formatDay("2026-12-05")).toBe("5. 12. 2026");
  });
});
