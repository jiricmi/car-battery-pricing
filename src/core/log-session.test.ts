import { describe, expect, it } from "vitest";
import {
  addCar,
  calculateSession,
  currentMonth,
  defaultCarId,
  loadDocument,
  logPreview,
  logSession,
  logSessionInput,
  monthKwh,
  monthTotal,
  sessionCost,
  sessionMonth,
  sessionsInMonth,
  setPrice,
  type CommandContext,
  type Doc,
  type LogDraft,
  type LogSessionInput,
} from "./index.ts";

/** Evening of 30 Nov 2026 in local time, so "today" is 2026-11-30 in any time zone. */
function testContext(now = new Date(2026, 10, 30, 21, 15)): CommandContext {
  let counter = 0;
  return { now, newId: () => `id-${++counter}` };
}

/** The default document ("Moje auto", 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return apply(setPrice(loaded.doc, { price }, testContext()));
}

function apply(result: ReturnType<typeof logSession>): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function pctInput(doc: Doc, p1: string, p2: string, date = "2026-11-30"): LogSessionInput {
  return { date, carId: doc.cars[0]!.id, note: "", inputs: { mode: "pct", p1, p2 } };
}

function meterInput(doc: Doc, start: string, end: string): LogSessionInput {
  return { date: "2026-11-30", carId: doc.cars[0]!.id, note: "", inputs: { mode: "meter", start, end } };
}

function kwhInput(doc: Doc, kwh: string, date = "2026-11-30"): LogSessionInput {
  return { date, carId: doc.cars[0]!.id, note: "", inputs: { mode: "kwh", kwh } };
}

describe("logging a Session in Procenta baterie mode", () => {
  it("stores 20 → 80 % of 77 kWh with 12 % losses as 51,74 kWh with the price, cap and loss snapshot", () => {
    const doc = docWithPrice("4,03");
    const ctx = testContext();

    const after = apply(logSession(doc, { ...pctInput(doc, "20", "80"), note: "  přes noc " }, ctx));

    expect(after.sessions).toEqual([
      {
        id: "id-1",
        date: "2026-11-30",
        carId: doc.cars[0]!.id,
        kwh: 51.74,
        price: 4.03,
        note: "přes noc",
        created: ctx.now.toISOString(),
        mode: "pct",
        p1: 20,
        p2: 80,
        cap: 77,
        loss: 12,
      },
    ]);
  });
});

describe("rejecting invalid Procenta baterie inputs (spec case 2): nothing is logged", () => {
  it.each([
    ["80 → 20 %", "80", "20", "Konečná procenta musí být větší než počáteční."],
    ["50 → 50 %", "50", "50", "Konečná procenta musí být větší než počáteční."],
    ["p1 below 0", "-5", "80", "Procenta musí být od 0 do 100."],
    ["p2 above 100", "20", "101", "Procenta musí být od 0 do 100."],
    ["an empty field", "20", "", "Zadejte procenta baterie před i po nabití."],
    ["text instead of a number", "dvacet", "80", "Procenta musí být číslo, např. 20."],
  ])("rejects %s", (_case, p1, p2, error) => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput(doc, p1, p2), testContext())).toEqual({ ok: false, error });
  });

  it("accepts the full range 0 → 100 % and decimals with a comma", () => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput(doc, "0", "100"), testContext()).ok).toBe(true);
    expect(apply(logSession(doc, pctInput(doc, "20,5", "80"), testContext())).sessions[0]).toMatchObject({
      p1: 20.5,
      kwh: 51.31, // 59,5 % × 77 × 1,12 = 51,3128
    });
  });
});

describe("logging a Session in Elektroměr od–do mode (spec case 3)", () => {
  it("stores the reading 1250,5 → 1268,9 as 18,40 kWh with the price snapshot and no cap/loss", () => {
    const doc = docWithPrice("4,03");

    const after = apply(logSession(doc, meterInput(doc, "1250,5", "1268.9"), testContext()));

    expect(after.sessions[0]).toEqual({
      id: "id-1",
      date: "2026-11-30",
      carId: doc.cars[0]!.id,
      kwh: 18.4,
      price: 4.03,
      note: "",
      created: testContext().now.toISOString(),
      mode: "meter",
      start: 1250.5,
      end: 1268.9,
    });
  });

  it.each([
    ["end equal to start", "1250,5", "1250,5", "Stav „do“ musí být větší než stav „od“."],
    ["end below start", "1268,9", "1250,5", "Stav „do“ musí být větší než stav „od“."],
    ["a negative start", "-1", "10", "Stav elektroměru nemůže být záporný."],
    ["an empty field", "", "10", "Zadejte stav elektroměru od i do."],
    ["text instead of a number", "1250,5", "hodně", "Stav elektroměru musí být číslo, např. 1250,5."],
  ])("rejects %s", (_case, start, end, error) => {
    const doc = docWithPrice();

    expect(logSession(doc, meterInput(doc, start, end), testContext())).toEqual({ ok: false, error });
  });
});

describe("logging a Session in Odečet mode (spec case 4)", () => {
  it("stores the kWh as entered, with the price snapshot and no cap/loss", () => {
    const doc = docWithPrice("4,03");

    const after = apply(logSession(doc, kwhInput(doc, "12,5"), testContext()));

    expect(after.sessions[0]).toEqual({
      id: "id-1",
      date: "2026-11-30",
      carId: doc.cars[0]!.id,
      kwh: 12.5,
      price: 4.03,
      note: "",
      created: testContext().now.toISOString(),
      mode: "kwh",
    });
  });

  it.each([
    ["0", "Množství musí být větší než 0 kWh."],
    ["-3,5", "Množství musí být větší než 0 kWh."],
    ["", "Zadejte množství v kWh."],
    ["moc", "Množství musí být číslo, např. 12,5."],
  ])("rejects %j", (kwh, error) => {
    const doc = docWithPrice();

    expect(logSession(doc, kwhInput(doc, kwh), testContext())).toEqual({ ok: false, error });
  });
});

describe("logging while the Price per kWh isn't set", () => {
  it("is rejected with the hint to set the price first", () => {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");

    expect(logSession(loaded.doc, pctInput(loaded.doc, "20", "80"), testContext())).toEqual({
      ok: false,
      error: "Nejdřív nastavte cenu za kWh",
    });
  });

  it("still shows the kWh in the preview", () => {
    const preview = calculateSession({ mode: "pct", p1: "20", p2: "80" }, { price: null, cap: 77, loss: 12 });

    expect(preview).toEqual({ ok: false, error: "Nejdřív nastavte cenu za kWh", kwh: 51.74 });
  });
});

describe("the Car preselected on Zápis", () => {
  /** "Moje auto" and Zoe (52 kWh, 10 %, ID "zoe"). */
  function twoCarDoc(): Doc {
    const ctx = { now: new Date(2026, 10, 30, 21, 15), newId: () => "zoe" };
    return apply(addCar(docWithPrice(), { name: "Zoe", cap: "52", loss: "10" }, ctx));
  }

  it("is the first Car while nothing is logged", () => {
    const doc = twoCarDoc();

    expect(defaultCarId(doc)).toBe(doc.cars[0]!.id);
  });

  it("is the Car of the last logged Session", () => {
    const doc = twoCarDoc();
    const first = apply(logSession(doc, { ...pctInput(doc, "20", "80"), carId: "zoe" }, testContext()));

    expect(defaultCarId(first)).toBe("zoe");
  });

  it("goes by when the Session was logged (created), not by its date or list position", () => {
    const doc = twoCarDoc();
    const mine = doc.cars[0]!.id;
    // Mine is logged later (created) but for an earlier day. Zoe is listed last
    // and has the later date: the clock was set back before logging it.
    let after = apply(
      logSession(doc, { ...pctInput(doc, "20", "80", "2026-11-10"), carId: mine }, testContext(new Date(2026, 10, 21, 22))),
    );
    after = apply(
      logSession(after, { ...pctInput(after, "20", "80", "2026-11-20"), carId: "zoe" }, testContext(new Date(2026, 10, 20, 22))),
    );

    expect(defaultCarId(after)).toBe(mine);
  });

  it("a logged pct Session snapshots the chosen Car's capacity and losses", () => {
    const doc = twoCarDoc();

    const after = apply(logSession(doc, { ...pctInput(doc, "20", "80"), carId: "zoe" }, testContext()));

    expect(after.sessions[0]).toMatchObject({ carId: "zoe", cap: 52, loss: 10, kwh: 34.32 }); // 0,6 × 52 × 1,1
  });
});

describe("snapshots (spec case 7)", () => {
  it("changing the price after logging leaves the earlier Session's price, cost and Month total alone", () => {
    const doc = docWithPrice("4,03");
    const logged = apply(logSession(doc, pctInput(doc, "20", "80"), testContext()));

    const repriced = apply(setPrice(logged, { price: "4,50" }, testContext()));

    expect(repriced.sessions[0]).toMatchObject({ kwh: 51.74, price: 4.03 });
    expect(sessionCost(repriced.sessions[0]!)).toBeCloseTo(208.5122, 10);
    expect(monthTotal(repriced, "2026-11")).toBe(209);
  });

  it("a Session logged after the change uses the new price", () => {
    const doc = docWithPrice("4,03");
    const logged = apply(logSession(doc, pctInput(doc, "20", "80"), testContext()));
    const repriced = apply(setPrice(logged, { price: "4,50" }, testContext()));

    const after = apply(logSession(repriced, pctInput(repriced, "20", "80"), testContext()));

    expect(after.sessions.map((session) => session.price)).toEqual([4.03, 4.5]);
    expect(monthTotal(after, "2026-11")).toBe(441); // 208,5122 + 232,83 = 441,3422
  });
});

describe("the date of a Session", () => {
  it("rejects tomorrow: a Session can't be in the future", () => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput(doc, "20", "80", "2026-12-01"), testContext())).toEqual({
      ok: false,
      error: "Datum nemůže být v budoucnosti.",
    });
  });

  it("accepts today, judged by the local calendar day just before midnight", () => {
    const doc = docWithPrice();
    const lateEvening = testContext(new Date(2026, 10, 30, 23, 59));

    expect(logSession(doc, pctInput(doc, "20", "80", "2026-11-30"), lateEvening).ok).toBe(true);
  });

  it.each([
    ["", "Zadejte datum."],
    ["30.11.2026", "Zadejte platné datum."],
    ["2026-02-30", "Zadejte platné datum."],
  ])("rejects %j", (date, error) => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput(doc, "20", "80", date), testContext())).toEqual({ ok: false, error });
  });

  it("puts a Session dated 2026-11-30 into 2026-11, not the month it was logged in (spec case 12)", () => {
    const doc = docWithPrice("4,03");
    const inDecember = testContext(new Date(2026, 11, 1, 0, 30));

    const after = apply(logSession(doc, pctInput(doc, "20", "80", "2026-11-30"), inDecember));

    expect(sessionMonth(after.sessions[0]!)).toBe("2026-11");
    expect(sessionsInMonth(after, "2026-11")).toEqual(after.sessions);
    expect(monthTotal(after, "2026-11")).toBe(209);
    expect(sessionsInMonth(after, "2026-12")).toEqual([]);
    expect(monthTotal(after, "2026-12")).toBe(0);
    expect(currentMonth(inDecember.now)).toBe("2026-12");
  });
});

describe("Session cost and Month total (spec case 1)", () => {
  it("at 4,03 Kč/kWh the 51,74 kWh Session costs 208,5122 Kč and alone makes a Month total of 209 Kč", () => {
    const doc = docWithPrice("4,03");
    const after = apply(logSession(doc, pctInput(doc, "20", "80"), testContext()));

    expect(sessionCost(after.sessions[0]!)).toBeCloseTo(208.5122, 10);
    expect(monthTotal(after, "2026-11")).toBe(209);
  });

  it("at 4,50 Kč/kWh the same Session costs 232,83 Kč and makes a Month total of 233 Kč", () => {
    const doc = docWithPrice("4,50");
    const after = apply(logSession(doc, pctInput(doc, "20", "80"), testContext()));

    expect(sessionCost(after.sessions[0]!)).toBeCloseTo(232.83, 10);
    expect(monthTotal(after, "2026-11")).toBe(233);
  });

  it("sums the month's unrounded costs and rounds once: 2 × 25,93 kWh at 4,03 is 209 Kč, not 104 + 104", () => {
    let doc = docWithPrice("4,03");
    for (const date of ["2026-11-02", "2026-11-03"]) {
      doc = apply(logSession(doc, { ...kwhInput(doc, "25,93"), date }, testContext()));
    }

    expect(monthTotal(doc, "2026-11")).toBe(209);
    expect(monthKwh(doc, "2026-11")).toBe(51.86);
  });
});

describe("the live preview on Zápis", () => {
  /** A Zápis draft for the default Car on 2026-11-30, all fields empty. */
  function draft(doc: Doc, fields: Partial<LogDraft> = {}): LogDraft {
    return {
      date: "2026-11-30",
      carId: doc.cars[0]!.id,
      note: "",
      mode: "pct",
      p1: "",
      p2: "",
      kwh: "",
      start: "",
      end: "",
      ...fields,
    };
  }

  it("shows kWh × price = cost and allows logging", () => {
    const doc = docWithPrice("4,03");

    expect(logPreview(doc, draft(doc, { p1: "20", p2: "80" }), testContext())).toEqual({
      canLog: true,
      kwh: 51.74,
      price: 4.03,
      cost: 51.74 * 4.03,
      text: "51,74 kWh × 4,03 Kč/kWh = 208,51 Kč",
      error: "",
    });
  });

  it("converts percentages with the selected Car's capacity and losses", () => {
    const doc = apply(addCar(docWithPrice("4,03"), { name: "Zoe", cap: "52", loss: "10" }, { ...testContext(), newId: () => "zoe" }));

    const preview = logPreview(doc, draft(doc, { carId: "zoe", p1: "20", p2: "80" }), testContext());

    expect(preview).toMatchObject({ canLog: true, kwh: 34.32, text: "34,32 kWh × 4,03 Kč/kWh = 138,31 Kč" });
  });

  it("shows only the kWh while the price isn't set, without an error (the price hint explains it)", () => {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");

    expect(logPreview(loaded.doc, draft(loaded.doc, { p1: "20", p2: "80" }), testContext())).toEqual({
      canLog: false,
      kwh: 51.74,
      price: null,
      cost: null,
      text: "51,74 kWh",
      error: "",
    });
  });

  it("stays quiet before anything is typed", () => {
    const doc = docWithPrice();

    expect(logPreview(doc, draft(doc, { mode: "meter" }), testContext())).toEqual({
      canLog: false,
      kwh: null,
      price: null,
      cost: null,
      text: "",
      error: "",
    });
  });

  it("explains invalid inputs once something is typed", () => {
    const doc = docWithPrice();

    expect(logPreview(doc, draft(doc, { p1: "80", p2: "20" }), testContext())).toMatchObject({
      canLog: false,
      text: "",
      error: "Konečná procenta musí být větší než počáteční.",
    });
  });

  it("keeps the calculation but blocks logging on a future date", () => {
    const doc = docWithPrice("4,03");

    expect(logPreview(doc, draft(doc, { date: "2026-12-01", kwh: "10", mode: "kwh" }), testContext())).toMatchObject({
      canLog: false,
      text: "10,00 kWh × 4,03 Kč/kWh = 40,30 Kč",
      error: "Datum nemůže být v budoucnosti.",
    });
  });

  it("gives logSession the active mode's fields only", () => {
    const doc = docWithPrice();

    expect(logSessionInput(draft(doc, { mode: "kwh", kwh: "12,5", p1: "20", note: "x" }))).toEqual({
      date: "2026-11-30",
      carId: doc.cars[0]!.id,
      note: "x",
      inputs: { mode: "kwh", kwh: "12,5" },
    });
  });
});
