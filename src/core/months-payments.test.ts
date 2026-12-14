import { describe, expect, it } from "vitest";
import {
  cancelPayment,
  deleteSession,
  listMonths,
  loadDocument,
  logSession,
  formatDay,
  formatMonth,
  markPaid,
  monthDetail,
  monthStatusLabel,
  outstanding,
  setPaymentDate,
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

function paidOn(doc: Doc, month: string, date: string): Doc {
  return apply(markPaid(doc, { month, date }, testContext()));
}

/** Deletes the Session logged on `date`; its month keeps any Payment. */
function deleteOn(doc: Doc, date: string): Doc {
  const session = doc.sessions.find((candidate) => candidate.date === date);
  if (!session) throw new Error(`no Session on ${date}`);
  return apply(deleteSession(doc, { id: session.id }, testContext()));
}

/** A September 2026 paid 120 Kč on 2026-10-01 whose only Session was then deleted. */
function onlyPaymentInSeptember(doc: Doc): Doc {
  const paid = paidOn(logKwh(doc, "2026-09-15", "29,78"), "2026-09", "2026-10-01"); // 120,0134 → 120 Kč
  return deleteOn(paid, "2026-09-15");
}

/** November 2026 paid 150 Kč on 2026-12-05, then shrunk to one Session of 25,93 kWh (104 Kč). */
function shrunkAfterPaying(doc: Doc): Doc {
  let paid = logKwh(doc, "2026-11-02", "25,93");
  paid = paidOn(logKwh(paid, "2026-11-03", "11,29"), "2026-11", "2026-12-05"); // 104,4979 + 45,4987 → 150 Kč
  return deleteOn(paid, "2026-11-03");
}

describe("month list", () => {
  it("is empty without Sessions and Payments", () => {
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

  it("also lists a month that has only a Payment, with a Month total of 0", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-11-10", "10");
    doc = onlyPaymentInSeptember(doc);

    const rows = listMonths(doc);

    expect(rows.map((row) => row.month)).toEqual(["2026-11", "2026-09"]);
    expect(rows[1]).toMatchObject({ month: "2026-09", kwh: 0, total: 0 });
  });
});

describe("Month total (spec case 11)", () => {
  it("sums two Sessions of 25,93 kWh at 4,03 (104,4979 each) exactly and rounds once: 209 Kč, not 208", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-11-02", "25,93");
    doc = logKwh(doc, "2026-11-20", "25,93");

    expect(listMonths(doc)).toEqual([
      { month: "2026-11", kwh: 51.86, total: 209, status: { kind: "unpaid" } },
    ]);
  });
});

describe("marking a month as paid (spec case 13)", () => {
  it("stores a Payment of the current Month total and lowers Outstanding by it", () => {
    let doc = docWithPrice("4,03");
    doc = logKwh(doc, "2026-11-02", "25,93");
    doc = logKwh(doc, "2026-11-20", "25,93");
    doc = logKwh(doc, "2026-12-01", "10"); // 40,30 → 40 Kč
    expect(outstanding(doc)).toBe(249);

    const paid = apply(markPaid(doc, { month: "2026-11", date: "2026-12-05" }, testContext()));

    expect(paid.payments).toEqual([{ month: "2026-11", date: "2026-12-05", amount: 209 }]);
    expect(outstanding(paid)).toBe(40);
    expect(listMonths(paid).map((row) => row.status)).toEqual([
      { kind: "unpaid" },
      { kind: "paid", payment: { month: "2026-11", date: "2026-12-05", amount: 209 } },
    ]);
  });
});

describe("what can't be marked paid", () => {
  it.each([
    ["a month without Sessions", "2026-10", "2026-12-05", "Měsíc nemá žádná nabíjení."],
    ["an empty date", "2026-11", "", "Zadejte datum."],
    ["a date in the future", "2026-11", "2026-12-15", "Datum nemůže být v budoucnosti."],
  ])("rejects %s and stores no Payment", (_, month, date, error) => {
    const doc = logKwh(docWithPrice(), "2026-11-02", "10");

    expect(markPaid(doc, { month, date }, testContext())).toEqual({ ok: false, error });
  });

  it("rejects a second Payment for the same month", () => {
    const doc = paidOn(logKwh(docWithPrice(), "2026-11-02", "10"), "2026-11", "2026-12-01");

    expect(markPaid(doc, { month: "2026-11", date: "2026-12-05" }, testContext())).toEqual({
      ok: false,
      error: "Měsíc už je zaplacený.",
    });
  });
});

describe("cancelling a Payment (spec case 16)", () => {
  it("makes the month unpaid again and raises Outstanding back", () => {
    const doc = paidOn(logKwh(docWithPrice("4,03"), "2026-11-02", "25,93"), "2026-11", "2026-12-05");
    expect(outstanding(doc)).toBe(0);

    const cancelled = apply(cancelPayment(doc, { month: "2026-11" }, testContext()));

    expect(cancelled.payments).toEqual([]);
    expect(listMonths(cancelled)).toEqual([{ month: "2026-11", kwh: 25.93, total: 104, status: { kind: "unpaid" } }]);
    expect(outstanding(cancelled)).toBe(104);
  });

  it("rejects a month that has no Payment", () => {
    const doc = logKwh(docWithPrice(), "2026-11-02", "10");

    expect(cancelPayment(doc, { month: "2026-11" }, testContext())).toEqual({ ok: false, error: "Měsíc nemá platbu." });
  });
});

describe("changing the Payment date", () => {
  it("changes only the date; the amount stays what was paid", () => {
    let doc = paidOn(logKwh(docWithPrice("4,03"), "2026-11-02", "25,93"), "2026-11", "2026-12-05");
    doc = logKwh(doc, "2026-11-03", "10"); // the month grows after paying

    const changed = apply(setPaymentDate(doc, { month: "2026-11", date: "2026-12-01" }, testContext()));

    expect(changed.payments).toEqual([{ month: "2026-11", date: "2026-12-01", amount: 104 }]);
  });

  it.each([
    ["an empty date", "", "Zadejte datum."],
    ["a date in the future", "2026-12-15", "Datum nemůže být v budoucnosti."],
  ])("rejects %s", (_, date, error) => {
    const doc = paidOn(logKwh(docWithPrice(), "2026-11-02", "10"), "2026-11", "2026-12-05");

    expect(setPaymentDate(doc, { month: "2026-11", date }, testContext())).toEqual({ ok: false, error });
  });

  it("rejects a month that has no Payment", () => {
    const doc = logKwh(docWithPrice(), "2026-11-02", "10");

    expect(setPaymentDate(doc, { month: "2026-11", date: "2026-12-01" }, testContext())).toEqual({
      ok: false,
      error: "Měsíc nemá platbu.",
    });
  });
});

describe("a month that changed after its Payment", () => {
  it("still owes the difference when it grew: Doplatit, and Outstanding rises by it", () => {
    let doc = paidOn(logKwh(docWithPrice("4,03"), "2026-11-02", "25,93"), "2026-11", "2026-12-05");
    doc = logKwh(doc, "2026-11-03", "25,93"); // 209 Kč now, 104 Kč paid

    expect(listMonths(doc)[0]!.status).toEqual({
      kind: "underpaid",
      payment: { month: "2026-11", date: "2026-12-05", amount: 104 },
      amount: 105,
    });
    expect(monthStatusLabel(listMonths(doc)[0]!.status)).toBe("Doplatit 105 Kč");
    expect(outstanding(doc)).toBe(105);
  });

  it("is overpaid when it shrank: Přeplaceno, and Outstanding can go negative", () => {
    const doc = shrunkAfterPaying(docWithPrice("4,03"));

    const status = listMonths(doc)[0]!.status;

    expect(status).toEqual({ kind: "overpaid", payment: { month: "2026-11", date: "2026-12-05", amount: 150 }, amount: 46 });
    expect(monthStatusLabel(status)).toBe("Přeplaceno 46 Kč");
    expect(outstanding(doc)).toBe(-46);
  });

  it("labels unpaid and exactly paid months Nezaplaceno and Zaplaceno", () => {
    const unpaid = logKwh(docWithPrice("4,03"), "2026-11-02", "25,93");
    const paid = paidOn(unpaid, "2026-11", "2026-12-05");

    expect(monthStatusLabel(listMonths(unpaid)[0]!.status)).toBe("Nezaplaceno");
    expect(monthStatusLabel(listMonths(paid)[0]!.status)).toBe("Zaplaceno");
  });
});

describe("cancelling a Payment of a changed month", () => {
  it("is allowed even when the month no longer matches the Payment", () => {
    const doc = shrunkAfterPaying(docWithPrice("4,03"));

    expect(outstanding(apply(cancelPayment(doc, { month: "2026-11" }, testContext())))).toBe(104);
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
    expect(detail).toMatchObject({ month: "2026-11", kwh: 82.64, total: 333, status: { kind: "unpaid" }, canMarkPaid: true });
  });

  it("can't be marked paid once it has a Payment", () => {
    const doc = paidOn(logKwh(docWithPrice(), "2026-11-02", "10"), "2026-11", "2026-12-05");

    expect(monthDetail(doc, "2026-11")).toMatchObject({ canMarkPaid: false, status: { kind: "paid" } });
  });

  it("can't be marked paid without Sessions, e.g. a month left with only its Payment", () => {
    const doc = onlyPaymentInSeptember(docWithPrice());

    expect(monthDetail(doc, "2026-09")).toMatchObject({
      sessions: [],
      total: 0,
      canMarkPaid: false,
      status: { kind: "overpaid", amount: 120 },
    });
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
