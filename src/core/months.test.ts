import { describe, expect, it } from "vitest";
import {
  listMonths,
  loadDocument,
  logSession,
  formatCost,
  formatDay,
  formatMonth,
  monthDetail,
  saveHomeCharging,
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

/** The default document (Battery 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return apply(saveHomeCharging(loaded.doc, { price, cap: "77", loss: "12" }, testContext()));
}

/** Logs a Odečet Session of `kwh` on `date` at the document's current price. */
function logKwh(doc: Doc, date: string, kwh: string, ctx = testContext()): Doc {
  return apply(logSession(doc, { date, note: "", inputs: { mode: "kwh", kwh } }, ctx));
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
  function log(doc: Doc, loggedAt: Date, input: LogSessionInput): Doc {
    return apply(logSession(doc, input, testContext(loggedAt)));
  }

  it("lists the month's Sessions by date, then by when they were logged, with their display details", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, new Date(2026, 11, 2, 8), { date: "2026-11-30", note: "přes noc", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = log(doc, new Date(2026, 11, 1, 9), { date: "2026-11-30", note: "", inputs: { mode: "meter", start: "1250,5", end: "1268,9" } });
    doc = log(doc, new Date(2026, 11, 3, 9), { date: "2026-11-02", note: "", inputs: { mode: "kwh", kwh: "12,5" } });
    doc = log(doc, new Date(2026, 11, 3, 9), { date: "2026-12-01", note: "jiný měsíc", inputs: { mode: "kwh", kwh: "1" } });

    const detail = monthDetail(doc, "2026-11");

    expect(detail.sessions.map(({ id: _id, session: _session, ...row }) => row)).toEqual([
      { date: "2026-11-02", kind: "home", detail: "12,50 kWh · 4,03 Kč/kWh", cost: expect.closeTo(50.375, 9), costText: "50,38 Kč", note: "", edited: false },
      { date: "2026-11-30", kind: "home", detail: "1250,5 → 1268,9 · 18,40 kWh · 4,03 Kč/kWh", cost: expect.closeTo(74.152, 9), costText: "74,15 Kč", note: "", edited: false },
      { date: "2026-11-30", kind: "home", detail: "20 → 80 % · 51,74 kWh · 4,03 Kč/kWh", cost: expect.closeTo(208.5122, 9), costText: "208,51 Kč", note: "přes noc", edited: false },
    ]);
    expect(detail).toEqual({ month: "2026-11", sessions: expect.any(Array), kwh: 82.64, total: expect.closeTo(333.0392, 9) });
  });

  it("shows a Public Session with its effective price, and a free one as zdarma", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-10", note: "Ionity", inputs: { kind: "public", kwh: "38,40", amount: "364,80" } });
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-11", note: "", inputs: { kind: "public", kwh: "20", amount: "0" } });

    expect(monthDetail(doc, "2026-11").sessions.map(({ id: _id, session: _session, ...row }) => row)).toEqual([
      { date: "2026-11-10", kind: "public", detail: "38,40 kWh · 9,50 Kč/kWh · veřejně", cost: 364.8, costText: "364,80 Kč", note: "Ionity", edited: false },
      { date: "2026-11-11", kind: "public", detail: "20,00 kWh · veřejně", cost: 0, costText: "zdarma", note: "", edited: false },
    ]);
  });
});

describe("Month total with Home and Public Sessions (spec case 12)", () => {
  it("is the exact sum of Home 51,74 kWh × 4,03 and Public 364,80: 573,31 Kč", () => {
    let doc = logKwh(docWithPrice("4,03"), "2026-11-05", "51,74");
    doc = apply(logSession(doc, { date: "2026-11-20", note: "", inputs: { kind: "public", kwh: "38,4", amount: "364,80" } }, testContext()));

    const [november] = listMonths(doc);

    expect(november).toEqual({ month: "2026-11", kwh: 90.14, total: expect.closeTo(573.3122, 9) });
    expect(formatCost(november!.total)).toBe("573,31 Kč");
    expect(monthDetail(doc, "2026-11").total).toBeCloseTo(573.3122, 9);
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
