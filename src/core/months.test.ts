import { describe, expect, it } from "vitest";
import {
  barCells,
  emptyPublicDetails,
  listMonths,
  loadDocument,
  logSession,
  formatCost,
  formatDay,
  formatMonth,
  monthDetail,
  monthSplit,
  saveHomeCharging,
  type CommandContext,
  type CommandResult,
  type Doc,
  type LogSessionInput,
} from "./index.ts";

/** Evening of 14 Dec 2026 in local time, so "today" is 2026-12-14 in any time zone. */
const TODAY = new Date(2026, 11, 14, 21, 15);

function testContext(now = TODAY): CommandContext {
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

describe("month list (spec case 15)", () => {
  const empty = { kwh: 0, total: 0, home: { kwh: 0, cost: 0 }, public: { kwh: 0, cost: 0 } };

  it("always has the current month, at 0,00 without Sessions, and no other months", () => {
    expect(listMonths(docWithPrice(), TODAY)).toEqual({ current: { month: "2026-12", ...empty }, others: [] });
  });

  it("lists the other months with Sessions once, newest first, whatever order they were logged in", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-10-15", "10");
    doc = logKwh(doc, "2026-12-01", "10");
    doc = logKwh(doc, "2025-12-31", "10");
    doc = logKwh(doc, "2026-10-01", "10");

    const { current, others } = listMonths(doc, TODAY);

    expect(current.month).toBe("2026-12");
    expect(current.kwh).toBe(10);
    expect(others.map((row) => row.month)).toEqual(["2026-10", "2025-12"]);
  });

  it("moves the ended month into the list once a new month starts", () => {
    const doc = logKwh(docWithPrice("4,03"), "2026-12-01", "10");

    const { current, others } = listMonths(doc, new Date(2027, 0, 1, 0, 5));

    expect(current).toEqual({ month: "2027-01", ...empty });
    expect(others.map((row) => row.month)).toEqual(["2026-12"]);
  });

  it("gives every month its Doma and Veřejně sums, 0 for a kind without Sessions", () => {
    let doc = logKwh(docWithPrice("4,03"), "2026-11-05", "51,74");
    doc = apply(logSession(doc, { date: "2026-12-02", note: "", inputs: { kind: "public", kwh: "20", amount: "0", details: emptyPublicDetails() } }, testContext()));

    const { current, others } = listMonths(doc, TODAY);

    expect(current).toEqual({ month: "2026-12", kwh: 20, total: 0, home: { kwh: 0, cost: 0 }, public: { kwh: 20, cost: 0 } });
    expect(others).toEqual([
      {
        month: "2026-11",
        kwh: 51.74,
        total: expect.closeTo(208.5122, 9),
        home: { kwh: 51.74, cost: expect.closeTo(208.5122, 9) },
        public: { kwh: 0, cost: 0 },
      },
    ]);
  });
});

describe("Month total (spec case 13)", () => {
  it("sums two Sessions of 25,93 kWh at 4,03 (104,4979 each) exactly, rounded only for display: 209,00 Kč", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-11-02", "25,93");
    doc = logKwh(doc, "2026-11-20", "25,93");

    const [november] = listMonths(doc, TODAY).others;

    expect(november).toMatchObject({ month: "2026-11", kwh: 51.86, total: expect.closeTo(208.9958, 9) });
    expect(formatCost(november!.total)).toBe("209,00 Kč");
  });

  it("shows a single Session of 208,5122 Kč as 208,51 Kč, not whole CZK", () => {
    const doc = logKwh(docWithPrice("4,03"), "2026-11-30", "51,74");

    expect(formatCost(listMonths(doc, TODAY).others[0]!.total)).toBe("208,51 Kč");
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
      { date: "2026-11-02", day: "2. 11. 2026", kindText: "doma", kind: "home", place: "", detail: "12,50 kWh · 4,03 Kč/kWh", cost: expect.closeTo(50.375, 9), costText: "50,38 Kč", note: "", edited: false, estimate: false },
      { date: "2026-11-30", day: "30. 11. 2026", kindText: "doma", kind: "home", place: "", detail: "1250,5 → 1268,9 · 18,40 kWh · 4,03 Kč/kWh", cost: expect.closeTo(74.152, 9), costText: "74,15 Kč", note: "", edited: false, estimate: false },
      { date: "2026-11-30", day: "30. 11. 2026", kindText: "doma", kind: "home", place: "", detail: "20 → 80 % · 51,74 kWh · 4,03 Kč/kWh", cost: expect.closeTo(208.5122, 9), costText: "208,51 Kč", note: "přes noc", edited: false, estimate: false },
    ]);
    expect(detail).toEqual({
      month: "2026-11",
      sessions: expect.any(Array),
      kwh: 82.64,
      total: expect.closeTo(333.0392, 9),
      home: { kwh: 82.64, cost: expect.closeTo(333.0392, 9) },
      public: { kwh: 0, cost: 0 },
    });
  });

  it("shows a Public Session with its effective price, and a free one as zdarma", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-10", note: "Ionity", inputs: { kind: "public", kwh: "38,40", amount: "364,80", details: emptyPublicDetails() } });
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-11", note: "", inputs: { kind: "public", kwh: "20", amount: "0", details: emptyPublicDetails() } });

    expect(monthDetail(doc, "2026-11").sessions.map(({ id: _id, session: _session, ...row }) => row)).toEqual([
      { date: "2026-11-10", day: "10. 11. 2026", kindText: "veřejně", kind: "public", place: "", detail: "38,40 kWh · 9,50 Kč/kWh", cost: 364.8, costText: "364,80 Kč", note: "Ionity", edited: false, estimate: false },
      { date: "2026-11-11", day: "11. 11. 2026", kindText: "veřejně", kind: "public", place: "", detail: "20,00 kWh", cost: 0, costText: "zdarma", note: "", edited: false, estimate: false },
    ]);
  });

  it("shows the Place of a Public Session on its own, not in the date or detail line", () => {
    const at = { kind: "public" as const, kwh: "38,40", amount: "364,80", details: { ...emptyPublicDetails(), place: "Humpolec, Shell u D1" } };
    const doc = log(docWithPrice("4,03"), new Date(2026, 11, 1), { date: "2026-11-10", note: "", inputs: at });

    expect(monthDetail(doc, "2026-11").sessions[0]).toMatchObject({
      day: "10. 11. 2026",
      kindText: "veřejně",
      place: "Humpolec, Shell u D1",
      detail: "38,40 kWh · 9,50 Kč/kWh",
    });
  });

  it("shows the Operator in the detail line after the price, by its name without countries", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-10", note: "", inputs: { kind: "public", kwh: "38,40", amount: "364,80", details: { ...emptyPublicDetails(), operator: "Shell" } } });
    doc = log(doc, new Date(2026, 11, 1), { date: "2026-11-11", note: "", inputs: { kind: "public", kwh: "20", amount: "0", details: { ...emptyPublicDetails(), operator: "GreenWay" } } });

    expect(monthDetail(doc, "2026-11").sessions.map((row) => row.detail)).toEqual([
      "38,40 kWh · 9,50 Kč/kWh · Shell",
      "20,00 kWh · GreenWay",
    ]);
  });

  function rowWithPower(amount: string, power: string): string {
    const doc = log(docWithPrice("4,03"), new Date(2026, 11, 1), {
      date: "2026-11-10",
      note: "",
      inputs: { kind: "public", kwh: "38,40", amount, details: { ...emptyPublicDetails(), power } },
    });
    return monthDetail(doc, "2026-11").sessions[0]!.detail;
  }

  it("ends a Public detail line with the Rated power in kW, without trailing zeros", () => {
    expect(rowWithPower("364,80", "150")).toBe("38,40 kWh · 9,50 Kč/kWh · 150 kW");
    expect(rowWithPower("364,80", "7,4")).toBe("38,40 kWh · 9,50 Kč/kWh · 7,4 kW");
    expect(rowWithPower("0", "22")).toBe("38,40 kWh · 22 kW");
  });

  it("leaves the Rated power out of the detail line when not filled in", () => {
    expect(rowWithPower("364,80", "")).toBe("38,40 kWh · 9,50 Kč/kWh");
  });

  it("shows kWh · Kč/kWh · Operator · Rated power", () => {
    const at = { kind: "public" as const, kwh: "38,40", amount: "364,80", details: { ...emptyPublicDetails(), operator: "Shell", power: "150" } };
    const doc = log(docWithPrice("4,03"), new Date(2026, 11, 1), { date: "2026-11-10", note: "", inputs: at });

    expect(monthDetail(doc, "2026-11").sessions[0]!.detail).toBe("38,40 kWh · 9,50 Kč/kWh · Shell · 150 kW");
  });
});

describe("Month total with Home and Public Sessions (spec case 12)", () => {
  it("is the exact sum of Home 51,74 kWh × 4,03 and Public 364,80: 573,31 Kč", () => {
    let doc = logKwh(docWithPrice("4,03"), "2026-11-05", "51,74");
    doc = apply(logSession(doc, { date: "2026-11-20", note: "", inputs: { kind: "public", kwh: "38,4", amount: "364,80", details: emptyPublicDetails() } }, testContext()));

    const [november] = listMonths(doc, TODAY).others;

    expect(november).toMatchObject({ month: "2026-11", kwh: 90.14, total: expect.closeTo(573.3122, 9) });
    expect(formatCost(november!.total)).toBe("573,31 Kč");
    expect(monthDetail(doc, "2026-11").total).toBeCloseTo(573.3122, 9);
  });

  it("splits it into Doma 208,51 and Veřejně 364,80 Kč, each with its kWh", () => {
    let doc = logKwh(docWithPrice("4,03"), "2026-11-05", "51,74");
    doc = apply(logSession(doc, { date: "2026-11-20", note: "", inputs: { kind: "public", kwh: "38,4", amount: "364,80", details: emptyPublicDetails() } }, testContext()));

    const { home, public: publicSum } = monthDetail(doc, "2026-11");

    expect(home).toEqual({ kwh: 51.74, cost: expect.closeTo(208.5122, 9) });
    expect(formatCost(home.cost)).toBe("208,51 Kč");
    expect(publicSum).toEqual({ kwh: 38.4, cost: 364.8 });
  });
});

describe("a month's cell bar", () => {
  /** The 14 cells of a tile: "H" Home, "P" Public, "." unlit. */
  function cells(home: number, publicAmounts: number[]): string {
    let doc = docWithPrice("1");
    if (home > 0) doc = logKwh(doc, "2026-11-05", String(home));
    for (const amount of publicAmounts) {
      doc = apply(logSession(doc, { date: "2026-11-20", note: "", inputs: { kind: "public", kwh: "10", amount: String(amount), details: emptyPublicDetails() } }, testContext()));
    }
    return barCells(14, monthSplit(monthDetail(doc, "2026-11"))).map((look) => (look === null ? "." : look === "home" ? "H" : "P")).join("");
  }

  it("splits Home and Public by Kč, Home first", () => {
    expect(cells(100, [100])).toBe("HHHHHHHPPPPPPP");
    expect(cells(200, [500])).toBe("HHHHPPPPPPPPPP");
  });

  it("is of one kind when the other one costs nothing", () => {
    expect(cells(100, [])).toBe("HHHHHHHHHHHHHH");
    expect(cells(0, [100])).toBe("PPPPPPPPPPPPPP");
    expect(cells(0, [0])).toBe("PPPPPPPPPPPPPP");
  });

  it("shows a tiny share by one cell", () => {
    expect(cells(1, [10000])).toBe("HPPPPPPPPPPPPP");
    expect(cells(1000, [0.5])).toBe("HHHHHHHHHHHHHP");
  });

  it("is unlit without Sessions", () => {
    expect(cells(0, [])).toBe("..............");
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
