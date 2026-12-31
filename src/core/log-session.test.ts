import { describe, expect, it } from "vitest";
import {
  calculateSession,
  currentMonth,
  emptyPublicDetails,
  formatCost,
  loadDocument,
  loggedToast,
  logPreview,
  logSession,
  logSessionInput,
  monthSums,
  sessionCost,
  sessionMonth,
  sessionsInMonth,
  saveHomeCharging,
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

/** The default document (Battery 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return setHome(loaded.doc, price);
}

/** Saves Nastavení: the price and the Battery. */
function setHome(doc: Doc, price: string, cap = "77", loss = "12"): Doc {
  return apply(saveHomeCharging(doc, { price, cap, loss }, testContext()));
}

function apply(result: ReturnType<typeof logSession>): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function pctInput(p1: string, p2: string, date = "2026-11-30"): LogSessionInput {
  return { date, note: "", inputs: { mode: "pct", p1, p2 } };
}

function meterInput(start: string, end: string): LogSessionInput {
  return { date: "2026-11-30", note: "", inputs: { mode: "meter", start, end } };
}

function kwhInput(kwh: string, date = "2026-11-30"): LogSessionInput {
  return { date, note: "", inputs: { mode: "kwh", kwh } };
}

function publicInput(kwh: string, amount: string, date = "2026-11-30"): LogSessionInput {
  return { date, note: "", inputs: { kind: "public", kwh, amount, details: emptyPublicDetails() } };
}

describe("logging a Public Session (spec case 5)", () => {
  it("stores the kWh rounded to 2 dp and the amount from the receipt, without price or mode; details left empty (spec case 25)", () => {
    const doc = docWithPrice();
    const ctx = testContext();

    const after = apply(logSession(doc, { ...publicInput("38,404", "364,8"), note: " Ionity " }, ctx));

    expect(after.sessions).toEqual([
      {
        id: "id-1",
        date: "2026-11-30",
        kind: "public",
        kwh: 38.4,
        amount: 364.8,
        note: "Ionity",
        created: ctx.now.toISOString(),
        place: "",
        operator: "",
        power: null,
        duration: null,
        idle: null,
        pricing: null,
        estimate: false,
      },
    ]);
    expect(sessionCost(after.sessions[0]!)).toBe(364.8);
  });

  it("stores the Place trimmed (spec case 25)", () => {
    const input = publicInput("38,4", "364,8");
    const withPlace: LogSessionInput = { ...input, inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), place: "  Humpolec, Shell u D1 " } } };

    const after = apply(logSession(docWithPrice(), withPlace, testContext()));

    expect(after.sessions[0]).toMatchObject({ kind: "public", place: "Humpolec, Shell u D1", operator: "", power: null });
  });

  it("stores the Operator picked from the list (spec case 25)", () => {
    const withOperator: LogSessionInput = {
      ...publicInput("38,4", "364,8"),
      inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), operator: "Shell" } },
    };

    expect(apply(logSession(docWithPrice(), withOperator, testContext())).sessions[0]).toMatchObject({ operator: "Shell" });
  });

  it.each([
    ["cez", "ČEZ"],
    [" E.on ", "E.ON"],
    ["eon", "E.ON"],
    ["teplarny  brno", "Teplárny Brno"],
    ["greenway", "GreenWay"],
    ["Hotel U Lípy ", "Hotel U Lípy"],
    ["   ", ""],
  ])("stores the Jiný… Operator %j as %j (spec case 27)", (typed, stored) => {
    const other: LogSessionInput = {
      ...publicInput("38,4", "364,8"),
      inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), operator: typed, operatorOther: true } },
    };

    expect(apply(logSession(docWithPrice(), other, testContext())).sessions[0]).toMatchObject({ operator: stored });
  });

  it("stores a Place of only spaces as not filled in", () => {
    const blank: LogSessionInput = { ...publicInput("20", "0"), inputs: { kind: "public", kwh: "20", amount: "0", details: { ...emptyPublicDetails(), place: "   " } } };

    expect(apply(logSession(docWithPrice(), blank, testContext())).sessions[0]).toMatchObject({ place: "" });
  });

  function publicWithPower(power: string): LogSessionInput {
    return { ...publicInput("38,4", "364,8"), inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), power } } };
  }

  it.each([
    ["7,4", 7.4],
    ["7.4", 7.4],
    [" 150 ", 150],
    ["1000", 1000],
    ["", null],
    ["  ", null],
  ])("stores the Rated power %j as %j (spec cases 25, 26)", (power, stored) => {
    expect(apply(logSession(docWithPrice(), publicWithPower(power), testContext())).sessions[0]).toMatchObject({ power: stored });
  });

  it.each([
    ["0", "Výkon musí být větší než 0 a nejvýš 1000 kW."],
    ["-5", "Výkon musí být větší než 0 a nejvýš 1000 kW."],
    ["1000,5", "Výkon musí být větší než 0 a nejvýš 1000 kW."],
    ["7,45", "Výkon může mít nejvýš 1 desetinné místo."],
    ["abc", "Výkon musí být číslo, např. 150."],
  ])("rejects the Rated power %j (spec case 26)", (power, error) => {
    expect(logSession(docWithPrice(), publicWithPower(power), testContext())).toEqual({ ok: false, error });
  });

  function publicWithDuration(duration: string): LogSessionInput {
    return { ...publicInput("38,4", "364,8"), inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), duration } } };
  }

  it.each([
    ["34", 2040],
    ["115", 6900],
    ["1:55", 6900],
    ["0:34", 2040],
    ["12:05", 43500],
    ["0:34:10", 2050],
    ["0:00:40", 40],
    [" 02:36:10 ", 9370],
    ["", null],
    ["  ", null],
  ])("stores the Duration %j as %j seconds (spec case 56)", (duration, stored) => {
    const after = apply(logSession(docWithPrice(), publicWithDuration(duration), testContext()));

    expect(after.sessions[0]).toMatchObject({ duration: stored, amount: 364.8, estimate: false });
  });

  const DURATION_FORMAT = "Dobu zadejte v minutách (34) nebo jako 1:55 či 0:34:10.";
  it.each([
    ["0", "Doba musí být větší než 0."],
    ["0:00", "Doba musí být větší než 0."],
    ["0:00:00", "Doba musí být větší než 0."],
    ["abc", DURATION_FORMAT],
    ["-5", DURATION_FORMAT],
    ["34,5", DURATION_FORMAT],
    ["34 min", DURATION_FORMAT],
    ["1:75", DURATION_FORMAT],
    ["1:5", DURATION_FORMAT],
    ["0:34:60", DURATION_FORMAT],
    [":34", DURATION_FORMAT],
    ["1:02:03:04", DURATION_FORMAT],
    ["9".repeat(400), DURATION_FORMAT],
  ])("rejects the Duration %j (spec case 56)", (duration, error) => {
    expect(logSession(docWithPrice(), publicWithDuration(duration), testContext())).toEqual({ ok: false, error });
  });

  it("logs amount 0 as a free Session costing 0", () => {
    const after = apply(logSession(docWithPrice(), publicInput("20", "0"), testContext()));

    expect(after.sessions[0]).toMatchObject({ kind: "public", kwh: 20, amount: 0 });
    expect(sessionCost(after.sessions[0]!)).toBe(0);
  });

  it.each([
    ["kWh 0", "0", "100", "Množství musí být větší než 0 kWh."],
    ["negative kWh", "-3", "100", "Množství musí být větší než 0 kWh."],
    ["empty kWh", "", "100", "Zadejte množství v kWh."],
    ["kWh not a number", "hodně", "100", "Množství musí být číslo, např. 12,5."],
    ["empty amount", "20", " ", "Zadejte zaplacenou částku."],
    ["a negative amount", "20", "-1", "Částka nemůže být záporná."],
    ["an amount with 3 decimals", "20", "12,345", "Částka může mít nejvýš 2 desetinná místa."],
    ["amount not a number", "20", "dvě stě", "Částka musí být číslo, např. 380."],
  ])("rejects %s", (_case, kwh, amount, error) => {
    expect(logSession(docWithPrice(), publicInput(kwh, amount), testContext())).toEqual({ ok: false, error });
  });

  it("rejects a future date", () => {
    expect(logSession(docWithPrice(), publicInput("20", "100", "2026-12-01"), testContext())).toEqual({
      ok: false,
      error: "Datum nemůže být v budoucnosti.",
    });
  });
});

describe("the Price per kWh not set (spec case 9)", () => {
  function defaultDoc(): Doc {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");
    return loaded.doc;
  }

  it("blocks a Home Session but not a Public one", () => {
    expect(logSession(defaultDoc(), kwhInput("10"), testContext())).toEqual({
      ok: false,
      error: "Nejdřív nastavte cenu za kWh",
    });
    expect(apply(logSession(defaultDoc(), publicInput("20", "100"), testContext())).sessions).toHaveLength(1);
  });
});

describe("logging a Session in Procenta baterie mode", () => {
  it("stores 20 → 80 % of 77 kWh with 12 % losses as 51,74 kWh with the price, cap and loss snapshot", () => {
    const doc = docWithPrice("4,03");
    const ctx = testContext();

    const after = apply(logSession(doc, { ...pctInput("20", "80"), note: "  přes noc " }, ctx));

    expect(after.sessions).toEqual([
      {
        id: "id-1",
        date: "2026-11-30",
        kind: "home",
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

    expect(logSession(doc, pctInput(p1, p2), testContext())).toEqual({ ok: false, error });
  });

  it("accepts the full range 0 → 100 % and decimals with a comma", () => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput("0", "100"), testContext()).ok).toBe(true);
    expect(apply(logSession(doc, pctInput("20,5", "80"), testContext())).sessions[0]).toMatchObject({
      p1: 20.5,
      kwh: 51.31, // 59,5 % × 77 × 1,12 = 51,3128
    });
  });
});

describe("logging a Session in Elektroměr od–do mode (spec case 3)", () => {
  it("stores the reading 1250,5 → 1268,9 as 18,40 kWh with the price snapshot and no cap/loss", () => {
    const doc = docWithPrice("4,03");

    const after = apply(logSession(doc, meterInput("1250,5", "1268.9"), testContext()));

    expect(after.sessions[0]).toEqual({
      id: "id-1",
      date: "2026-11-30",
      kind: "home",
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

    expect(logSession(doc, meterInput(start, end), testContext())).toEqual({ ok: false, error });
  });
});

describe("logging a Session in Odečet mode (spec case 4)", () => {
  it("stores the kWh as entered, with the price snapshot and no cap/loss", () => {
    const doc = docWithPrice("4,03");

    const after = apply(logSession(doc, kwhInput("12,5"), testContext()));

    expect(after.sessions[0]).toEqual({
      id: "id-1",
      date: "2026-11-30",
      kind: "home",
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

    expect(logSession(doc, kwhInput(kwh), testContext())).toEqual({ ok: false, error });
  });
});

describe("logging while the Price per kWh isn't set", () => {
  it("is rejected with the hint to set the price first", () => {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");

    expect(logSession(loaded.doc, pctInput("20", "80"), testContext())).toEqual({
      ok: false,
      error: "Nejdřív nastavte cenu za kWh",
    });
  });

  it("still shows the kWh in the preview", () => {
    const preview = calculateSession({ mode: "pct", p1: "20", p2: "80" }, { price: null, cap: 77, loss: 12 });

    expect(preview).toEqual({ ok: false, error: "Nejdřív nastavte cenu za kWh", kwh: 51.74 });
  });
});

describe("the Battery (spec case 8)", () => {
  it("a logged pct Session snapshots the Battery's capacity and losses", () => {
    const doc = setHome(docWithPrice(), "4,03", "52", "10");

    const after = apply(logSession(doc, pctInput("20", "80"), testContext()));

    expect(after.sessions[0]).toMatchObject({ cap: 52, loss: 10, kwh: 34.32 }); // 0,6 × 52 × 1,1
  });

  it("changing the Battery never changes earlier Sessions; only new ones use it", () => {
    const logged = apply(logSession(docWithPrice(), pctInput("20", "80"), testContext()));

    const changed = setHome(logged, "4,03", "60", "5");

    expect(changed.sessions).toEqual(logged.sessions);
    expect(changed.sessions[0]).toMatchObject({ kwh: 51.74, cap: 77, loss: 12 });
    const next = apply(logSession(changed, pctInput("20", "80"), testContext()));
    expect(next.sessions[1]).toMatchObject({ kwh: 37.8, cap: 60, loss: 5 }); // 60 % × 60 × 1,05
  });
});

describe("snapshots (spec case 7)", () => {
  it("changing the price after logging leaves the earlier Session's price, cost and Month total alone", () => {
    const doc = docWithPrice("4,03");
    const logged = apply(logSession(doc, pctInput("20", "80"), testContext()));

    const repriced = setHome(logged, "4,50");

    expect(repriced.sessions[0]).toMatchObject({ kwh: 51.74, price: 4.03 });
    expect(sessionCost(repriced.sessions[0]!)).toBeCloseTo(208.5122, 10);
    expect(formatCost(monthSums(repriced, "2026-11").total)).toBe("208,51 Kč");
  });

  it("a Session logged after the change uses the new price", () => {
    const doc = docWithPrice("4,03");
    const logged = apply(logSession(doc, pctInput("20", "80"), testContext()));
    const repriced = setHome(logged, "4,50");

    const after = apply(logSession(repriced, pctInput("20", "80"), testContext()));

    expect(after.sessions).toMatchObject([{ price: 4.03 }, { price: 4.5 }]);
    expect(monthSums(after, "2026-11").total).toBeCloseTo(441.3422, 10); // 208,5122 + 232,83
  });
});

describe("the date of a Session", () => {
  it("rejects tomorrow: a Session can't be in the future", () => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput("20", "80", "2026-12-01"), testContext())).toEqual({
      ok: false,
      error: "Datum nemůže být v budoucnosti.",
    });
  });

  it("accepts today, judged by the local calendar day just before midnight", () => {
    const doc = docWithPrice();
    const lateEvening = testContext(new Date(2026, 10, 30, 23, 59));

    expect(logSession(doc, pctInput("20", "80", "2026-11-30"), lateEvening).ok).toBe(true);
  });

  it.each([
    ["", "Zadejte datum."],
    ["30.11.2026", "Zadejte platné datum."],
    ["2026-02-30", "Zadejte platné datum."],
  ])("rejects %j", (date, error) => {
    const doc = docWithPrice();

    expect(logSession(doc, pctInput("20", "80", date), testContext())).toEqual({ ok: false, error });
  });

  it("puts a Session dated 2026-11-30 into 2026-11, not the month it was logged in (spec case 14)", () => {
    const doc = docWithPrice("4,03");
    const inDecember = testContext(new Date(2026, 11, 1, 0, 30));

    const after = apply(logSession(doc, pctInput("20", "80", "2026-11-30"), inDecember));

    expect(sessionMonth(after.sessions[0]!)).toBe("2026-11");
    expect(sessionsInMonth(after, "2026-11")).toEqual(after.sessions);
    expect(monthSums(after, "2026-11").total).toBeCloseTo(208.5122, 10);
    expect(sessionsInMonth(after, "2026-12")).toEqual([]);
    expect(monthSums(after, "2026-12").total).toBe(0);
    expect(currentMonth(inDecember.now)).toBe("2026-12");
  });
});

describe("Session cost and Month total (spec case 1)", () => {
  it("at 4,03 Kč/kWh the 51,74 kWh Session costs 208,5122 Kč and alone makes a Month total of 208,51 Kč", () => {
    const doc = docWithPrice("4,03");
    const after = apply(logSession(doc, pctInput("20", "80"), testContext()));

    expect(sessionCost(after.sessions[0]!)).toBeCloseTo(208.5122, 10);
    expect(formatCost(monthSums(after, "2026-11").total)).toBe("208,51 Kč");
  });

  it("at 4,50 Kč/kWh the same Session costs 232,83 Kč and makes a Month total of 232,83 Kč", () => {
    const doc = docWithPrice("4,50");
    const after = apply(logSession(doc, pctInput("20", "80"), testContext()));

    expect(sessionCost(after.sessions[0]!)).toBeCloseTo(232.83, 10);
    expect(formatCost(monthSums(after, "2026-11").total)).toBe("232,83 Kč");
  });
});

describe("the live preview on Zápis", () => {
  /** A Zápis draft on 2026-11-30, all fields empty. */
  function draft(fields: Partial<LogDraft> = {}): LogDraft {
    return {
      date: "2026-11-30",
      note: "",
      kind: "home",
      publicKwh: "",
      amount: "",
      mode: "pct",
      p1: "",
      p2: "",
      kwh: "",
      start: "",
      end: "",
      details: emptyPublicDetails(),
      ...fields,
    };
  }

  /** The default document, its Price per kWh not set. */
  function docWithoutPrice(): Doc {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");
    return loaded.doc;
  }

  it("gives the cost, kWh and Price per kWh as values and allows logging", () => {
    expect(logPreview(docWithPrice("4,03"), draft({ p1: "20", p2: "80" }), testContext())).toEqual({
      canLog: true,
      kwh: 51.74,
      price: 4.03,
      cost: 51.74 * 4.03,
      estimate: false,
      battery: { before: 20, after: 80 },
      minutes: null,
      problem: null,
      invalid: [],
    });
  });

  it("converts percentages with the Battery's capacity and losses", () => {
    const doc = setHome(docWithPrice(), "4,03", "52", "10");

    expect(logPreview(doc, draft({ p1: "20", p2: "80" }), testContext())).toMatchObject({ canLog: true, kwh: 34.32, cost: 34.32 * 4.03 });
  });

  it("has a battery in pct mode only, unknown until the inputs are valid", () => {
    const battery = (fields: Partial<LogDraft>) => logPreview(docWithPrice(), draft(fields), testContext()).battery;

    expect(battery({ p1: "20,5", p2: "80" })).toEqual({ before: 20.5, after: 80 });
    expect(battery({ p1: "20" })).toEqual({ before: null, after: null });
    expect(battery({ p1: "80", p2: "20" })).toEqual({ before: null, after: null });
    expect(battery({ mode: "kwh", kwh: "10", p1: "20", p2: "80" })).toBeNull();
    expect(battery({ kind: "public", publicKwh: "20", amount: "100", p1: "20", p2: "80" })).toBeNull();
  });

  it.each([
    ["nothing typed", {}],
    ["valid inputs", { p1: "20", p2: "80" }],
    ["invalid inputs", { p1: "80", p2: "20" }],
    ["an invalid date", { date: "" }],
  ])("asks for the Price per kWh first while it isn't set: %s", (_case, fields) => {
    expect(logPreview(docWithoutPrice(), draft(fields), testContext())).toMatchObject({
      canLog: false,
      price: null,
      cost: null,
      problem: "Nejdřív nastavte cenu za kWh",
    });
  });

  it("still knows the kWh while the price isn't set", () => {
    expect(logPreview(docWithoutPrice(), draft({ p1: "20", p2: "80" }), testContext()).kwh).toBe(51.74);
  });

  it.each([
    ["Procenta baterie", { mode: "pct" }, "Zadejte procenta baterie před i po nabití."],
    ["Odečet", { mode: "kwh" }, "Zadejte množství v kWh."],
    ["Elektroměr od–do", { mode: "meter" }, "Zadejte stav elektroměru od i do."],
    ["Veřejně", { kind: "public" }, "Zadejte množství v kWh."],
  ] as const)("says what is missing before anything is typed, with no field invalid: %s", (_case, fields, problem) => {
    expect(logPreview(docWithPrice(), draft(fields), testContext())).toMatchObject({
      canLog: false,
      kwh: null,
      price: null,
      cost: null,
      problem,
      invalid: [],
    });
  });

  it.each([
    ["the end below the start", { p1: "80", p2: "20" }, "Konečná procenta musí být větší než počáteční.", ["p2"]],
    ["percent out of range", { p1: "-5", p2: "120" }, "Procenta musí být od 0 do 100.", ["p1", "p2"]],
    ["percent not a number", { p1: "dvacet", p2: "80" }, "Procenta musí být číslo, např. 20.", ["p1"]],
    ["kWh 0", { mode: "kwh", kwh: "0" }, "Množství musí být větší než 0 kWh.", ["kwh"]],
    ["a negative reading", { mode: "meter", start: "-1", end: "10" }, "Stav elektroměru nemůže být záporný.", ["start"]],
    ["a reading not a number", { mode: "meter", start: "1", end: "x" }, "Stav elektroměru musí být číslo, např. 1250,5.", ["end"]],
    ["readings the other way round", { mode: "meter", start: "20", end: "10" }, "Stav „do“ musí být větší než stav „od“.", ["end"]],
    ["Public kWh and amount", { kind: "public", publicKwh: "0", amount: "-1" }, "Množství musí být větší než 0 kWh.", ["publicKwh", "amount"]],
  ] as const)("says what is wrong and in which fields: %s", (_case, fields, problem, invalid) => {
    expect(logPreview(docWithPrice(), draft(fields), testContext())).toMatchObject({ canLog: false, cost: null, problem, invalid });
  });

  it("blocks logging on a future date", () => {
    expect(logPreview(docWithPrice("4,03"), draft({ date: "2026-12-01", kwh: "10", mode: "kwh" }), testContext())).toMatchObject({
      canLog: false,
      problem: "Datum nemůže být v budoucnosti.",
      invalid: ["date"],
    });
  });

  it("gives logSession the active mode's fields only", () => {
    expect(logSessionInput(draft({ mode: "kwh", kwh: "12,5", p1: "20", note: "x", publicKwh: "7" }))).toEqual({
      date: "2026-11-30",
      note: "x",
      inputs: { mode: "kwh", kwh: "12,5" },
    });
  });

  it("gives logSession the Public fields and details only on Veřejně, the Home ones kept aside", () => {
    const typed = draft({ kind: "public", publicKwh: "51,74", amount: "494,95", kwh: "12,5", details: { ...emptyPublicDetails(), place: "Humpolec" } });

    expect(logSessionInput(typed)).toEqual({
      date: "2026-11-30",
      note: "",
      inputs: { kind: "public", kwh: "51,74", amount: "494,95", details: { ...emptyPublicDetails(), place: "Humpolec" } },
    });
  });

  it("keeps the details aside on Doma", () => {
    expect(logSessionInput(draft({ mode: "kwh", kwh: "12,5", details: { ...emptyPublicDetails(), place: "Humpolec" } })).inputs).toEqual({ mode: "kwh", kwh: "12,5" });
  });

  it("blocks logging with an invalid Rated power and says why", () => {
    const typed = draft({ kind: "public", publicKwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), power: "abc", powerOther: true } });

    expect(logPreview(docWithPrice(), typed, testContext())).toMatchObject({ canLog: false, problem: "Výkon musí být číslo, např. 150." });
  });

  it("blocks logging with an invalid Duration and says why", () => {
    const typed = draft({ kind: "public", publicKwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), duration: "0" } });

    expect(logPreview(docWithPrice(), typed, testContext())).toMatchObject({ canLog: false, problem: "Doba musí být větší než 0." });
  });

  it("logs with jiný selected and its field empty, as no Rated power", () => {
    const typed = draft({ kind: "public", publicKwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), powerOther: true } });

    expect(logPreview(docWithPrice(), typed, testContext())).toMatchObject({ canLog: true, problem: null });
    expect(apply(logSession(docWithPrice(), logSessionInput(typed), testContext())).sessions[0]).toMatchObject({ power: null });
  });

  it("gives a Public Session's effective price", () => {
    expect(logPreview(docWithPrice(), draft({ kind: "public", publicKwh: "51,74", amount: "494,95" }), testContext())).toEqual({
      canLog: true,
      kwh: 51.74,
      price: 494.95 / 51.74,
      cost: 494.95,
      estimate: false,
      battery: null,
      minutes: null,
      problem: null,
      invalid: [],
    });
  });

  it("has no price per kWh for a free Public Session", () => {
    const preview = logPreview(docWithPrice(), draft({ kind: "public", publicKwh: "20", amount: "0" }), testContext());

    expect(preview).toMatchObject({ canLog: true, kwh: 20, cost: 0, price: null, problem: null });
  });

  it("lets a Public Session be logged while the price isn't set", () => {
    const preview = logPreview(docWithoutPrice(), draft({ kind: "public", publicKwh: "20", amount: "100" }), testContext());

    expect(preview).toMatchObject({ canLog: true, kwh: 20, cost: 100, price: 5, problem: null });
  });

  it("explains a missing amount", () => {
    expect(logPreview(docWithPrice(), draft({ kind: "public", publicKwh: "20" }), testContext())).toMatchObject({
      canLog: false,
      cost: null,
      problem: "Zadejte zaplacenou částku.",
    });
  });
});

describe("the toast after logging", () => {
  it("names the kind with the kWh and the cost", () => {
    let doc = apply(logSession(docWithPrice("4,03"), pctInput("20", "80"), testContext()));
    doc = apply(logSession(doc, publicInput("51,74", "494,95"), testContext()));
    doc = apply(logSession(doc, publicInput("20", "0"), testContext()));

    expect(doc.sessions.map(loggedToast)).toEqual([
      "Zapsáno doma: 51,74 kWh · 208,51 Kč",
      "Zapsáno veřejně: 51,74 kWh · 494,95 Kč",
      "Zapsáno veřejně: 20,00 kWh · zdarma",
    ]);
  });
});
