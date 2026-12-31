import { describe, expect, it } from "vitest";
import {
  bandCards,
  editSession,
  editSessionInput,
  emptyPublicDetails,
  fillFromReceipt,
  loadDocument,
  loggedToast,
  logPreview,
  logSession,
  monthDetail,
  serializeDocument,
  sessionEditDraft,
  previousCostText,
  sessionEditImpact,
  statement,
  withDraftEdit,
  withDraftField,
  withDraftKind,
  withReceiptDraftEdit,
  type CommandContext,
  type Doc,
  type PriceBand,
  type PriceList,
  type PublicDetailsDraft,
  type PublicInputs,
  type ReceiptDraft,
  type SessionEditDraft,
} from "./index.ts";

/** Evening of 15 Jan 2027 in local time, so both ČEZ Price lists are in the past. */
function testContext(now = new Date(2027, 0, 15, 21, 15)): CommandContext {
  let counter = 0;
  return { now, newId: () => `id-${++counter}` };
}

/** The default document, without a Price per kWh. */
function emptyDoc(settings: Partial<Doc["settings"]> = {}): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return { ...loaded.doc, settings: { ...loaded.doc.settings, ...settings } };
}

type Typed = Partial<Omit<PublicInputs, "kind" | "details"> & PublicDetailsDraft> & { date?: string };

/** What logging a Public Session as typed gives: by default 10 kWh, no amount, 34 minutes, on 2026-12-15. */
function log(typed: Typed, doc = emptyDoc()) {
  const { date = "2026-12-15", kwh = "10", amount = "", band, current, idle, ...details } = typed;
  const inputs = { kind: "public" as const, kwh, amount, band, current, idle, details: { ...emptyPublicDetails(), duration: "34", ...details } };
  return logSession(doc, { date, note: "", inputs }, testContext());
}

function logged(typed: Typed, doc = emptyDoc()) {
  const result = log(typed, doc);
  if (!result.ok) throw new Error(`rejected: ${result.error}`);
  const session = result.doc.sessions.at(-1)!;
  if (session.kind !== "public") throw new Error("a Public Session");
  return session;
}

/** The band an Estimate was worked out from, or why there's none. */
function bandOf(typed: Typed, doc = emptyDoc()): string {
  const result = log(typed, doc);
  return result.ok ? logged(typed, doc).pricing!.band : result.error;
}

const PICK_BAND = "Vyberte pásmo ceníku, nebo zadejte částku.";

function band(fields: Partial<PriceBand> = {}): PriceBand {
  return { name: "DC", current: null, minKw: null, maxKw: null, pricePerKwh: 10, freeMinutes: 30, feePerMinute: 2, ...fields };
}

function priceList(fields: Partial<PriceList> = {}): PriceList {
  return { operator: "PRE", plan: "START", monthlyFee: 0, planNote: "", validFrom: "2025-12-01", validTo: null, source: null, bands: [band()], ...fields };
}

describe("the amount worked out from a Price list (spec case 52)", () => {
  it("is logged as an Estimate with a snapshot of the band's terms", () => {
    expect(logged({ operator: "PRE", power: "150", kwh: "38,4", duration: "34" })).toEqual({
      id: "id-1",
      date: "2026-12-15",
      kind: "public",
      kwh: 38.4,
      amount: 545.6, // 38,4 × 14 + 4 × 2
      idle: null,
      pricing: { priceList: "PRE START", band: "UFC", pricePerKwh: 14, freeMinutes: 30, feePerMinute: 2 },
      estimate: true,
      place: "",
      operator: "PRE",
      power: 150,
      duration: 2040,
      note: "",
      created: testContext().now.toISOString(),
    });
  });

  it.each([
    ["10", 140],
    ["30", 140],
    ["0:30:01", 142],
    ["34", 148],
    ["0:34:10", 150],
    ["1:55", 310],
  ])("counts each started minute over the 30 free ones: %s → %d Kč", (duration, amount) => {
    expect(logged({ operator: "PRE", power: "150", duration }).amount).toBe(amount);
  });

  it("adds the Idle amount", () => {
    expect(logged({ operator: "PRE", power: "150", kwh: "38,4", idle: "40" })).toMatchObject({ amount: 585.6, idle: 40, estimate: true });
  });

  it.each([
    ["0", "Prostoj musí být větší než 0 Kč."],
    ["-5", "Prostoj musí být větší než 0 Kč."],
    ["1,234", "Prostoj může mít nejvýš 2 desetinná místa."],
    ["moc", "Prostoj musí být číslo, např. 40."],
  ])("rejects the Idle amount %j", (idle, error) => {
    expect(log({ operator: "PRE", power: "150", idle })).toEqual({ ok: false, error });
  });

  it("is rounded to 2 decimals, half away from zero", () => {
    // 27,65 × 16,90 = 467,285, where binary floats fall just short of the half
    expect(logged({ operator: "E.ON", power: "350", kwh: "27,65", duration: "20" }).amount).toBe(467.29);
  });

  it("needs a Duration, unless the band has no minute fee", () => {
    expect(log({ operator: "PRE", power: "150", duration: "" })).toEqual({ ok: false, error: "Zadejte dobu: po 30 min se platí 2 Kč/min.", onCards: true });
    expect(logged({ operator: "Shell", kwh: "30", duration: "" })).toMatchObject({ amount: 450, duration: null, estimate: true });
    expect(logged({ operator: "Shell", kwh: "30", duration: "5:00" })).toMatchObject({ amount: 450, duration: 18000 });
  });

  it("uses the day rate of an Operator with a night one", () => {
    expect(logged({ operator: "E.ON", power: "50", duration: "2:01" }).amount).toBe(97);
  });

  it("works for the Operator typed as Jiný…", () => {
    expect(logged({ operator: "eon", operatorOther: true, power: "50" })).toMatchObject({ operator: "E.ON", amount: 95, estimate: true });
  });
});

describe("the Price list used (spec case 53)", () => {
  it.each([
    ["2026-11-01", 159],
    ["2026-12-31", 159],
    ["2027-01-01", 170],
  ])("is the one valid on the date: ČEZ on %s → %d Kč", (date, amount) => {
    expect(logged({ operator: "ČEZ", power: "150", date }).amount).toBe(amount);
  });

  it("is none before the first one", () => {
    expect(log({ operator: "ČEZ", power: "150", date: "2026-10-01" })).toEqual({
      ok: false,
      error: "Pro 1. 10. 2026 ceník ČEZ nemám. Zadejte částku.",
      onCards: true,
    });
  });

  it("is one without a start date on any day", () => {
    expect(logged({ operator: "Shell", date: "2020-01-01" }).amount).toBe(150);
  });

  it("is none once the latest one has ended, even with an older open one", () => {
    const priceLists = [priceList({ validFrom: "2026-01-01", validTo: "2026-06-30" })];

    expect(log({ operator: "PRE", power: "150" }, emptyDoc({ priceLists })).ok).toBe(false);
  });

  it.each(["Ionity", "constructor"])("is none for the Operator %s, so the amount has to be entered", (operator) => {
    const error = `Ceník ${operator} nemám. Zadejte částku.`;

    expect(log({ operator, power: "350" })).toEqual({ ok: false, error, onCards: true });
    expect(logged({ operator, power: "350", amount: "300" })).toMatchObject({ amount: 300, estimate: false });
  });

  it("is that of the picked Plan", () => {
    const pricing = logged({ operator: "PRE", power: "150" }, emptyDoc({ plans: { PRE: "GOLD" } })).pricing;

    expect(pricing).toMatchObject({ priceList: "PRE GOLD", pricePerKwh: 12 });
  });

  it("is the user's own one instead of the bundled one with the same identity", () => {
    const doc = emptyDoc({ priceLists: [priceList({ bands: [band({ pricePerKwh: 13.37 })] })] });

    expect(logged({ operator: "PRE", power: "150", duration: "30" }, doc).amount).toBe(133.7);
    expect(logged({ operator: "PRE", power: "150", duration: "30" }, emptyDoc()).amount).toBe(140);
  });

  it("is the user's added one from its start date", () => {
    const doc = emptyDoc({ priceLists: [priceList({ validFrom: "2027-01-10", bands: [band({ pricePerKwh: 20 })] })] });

    expect(logged({ operator: "PRE", power: "150", duration: "30", date: "2027-01-09" }, doc).amount).toBe(140);
    expect(logged({ operator: "PRE", power: "150", duration: "30", date: "2027-01-10" }, doc).amount).toBe(200);
  });

  it("changing it later leaves a logged Session alone", () => {
    const result = log({ operator: "PRE", power: "150" });
    if (!result.ok) throw new Error(result.error);
    const changed = { ...result.doc, settings: { ...result.doc.settings, priceLists: [priceList()] } };
    const stored = loadDocument(serializeDocument(changed), testContext());

    expect(stored).toMatchObject({ ok: true, doc: { sessions: result.doc.sessions } });
  });
});

describe("the Price band (spec case 54)", () => {
  it.each([
    ["PRE", "22", "2026-12-15", "AC"],
    ["PRE", "49", "2026-12-15", "DC"],
    ["PRE", "50", "2026-12-15", "DC"],
    ["PRE", "149", "2026-12-15", "DC"],
    ["PRE", "150", "2026-12-15", "UFC"],
    ["ČEZ", "49", "2026-12-31", "do 49 kW"],
    ["ČEZ", "149", "2026-12-31", "50–149 kW"],
    ["ČEZ", "49", "2027-01-01", "49 až pod 149 kW"],
    ["ČEZ", "149", "2027-01-01", "od 149 kW"],
    ["E.ON", "22", "2026-12-15", "AC do 100 kW"],
    ["E.ON", "43", "2026-12-15", "AC do 100 kW"],
    ["E.ON", "50", "2026-12-15", "DC do 100 kW"],
    ["E.ON", "101", "2026-12-15", "101–200 kW"],
    ["E.ON", "500", "2026-12-15", PICK_BAND],
    ["PRE", "", "2026-12-15", PICK_BAND],
    ["Shell", "", "2026-12-15", "DC"],
    ["Shell", "22", "2026-12-15", "DC"],
  ])("%s at %s kW on %s → %s", (operator, power, date, expected) => {
    expect(bandOf({ operator, power, date })).toBe(expected);
  });

  it("goes by AC or DC on the Receipt when more bands fit", () => {
    expect(bandOf({ operator: "PRE", power: "22", current: "DC" })).toBe("DC");
    expect(bandOf({ operator: "PRE", power: "49", current: "AC" })).toBe("AC");
    expect(bandOf({ operator: "PRE", power: "150", current: "AC" })).toBe("UFC");
    expect(bandOf({ operator: "PRE", power: "", current: "DC" })).toBe(PICK_BAND);
  });

  it("is the one the user picked", () => {
    expect(bandOf({ operator: "PRE", power: "22", band: "UFC" })).toBe("UFC");
    expect(bandOf({ operator: "PRE", power: "", band: "AC" })).toBe("AC");
  });
});

describe("an entered amount (spec case 55)", () => {
  it.each([
    ["500", 500],
    ["0", 0],
  ])("%s wins over the Price list and isn't an Estimate", (amount, stored) => {
    expect(logged({ operator: "PRE", power: "150", amount, idle: "40", band: "UFC" })).toMatchObject({
      amount: stored,
      idle: null,
      pricing: null,
      estimate: false,
      duration: 2040,
    });
  });

  it("is required without an Operator", () => {
    expect(log({})).toEqual({ ok: false, error: "Zadejte zaplacenou částku." });
  });
});

/** The Zápis form on Veřejně as typed, by default on 2026-12-15 with nothing filled in. */
function draft({ details, ...fields }: Partial<Omit<ReceiptDraft, "details">> & { details?: Partial<PublicDetailsDraft> } = {}): ReceiptDraft {
  return {
    kind: "public",
    mode: "pct",
    date: "2026-12-15",
    startedOn: "2027-01-15",
    note: "",
    p1: "",
    p2: "",
    kwh: "",
    start: "",
    end: "",
    publicKwh: "",
    amount: "",
    receiptNotes: {},
    ...fields,
    details: { ...emptyPublicDetails(), ...details },
  };
}

const PRE_UFC = { operator: "PRE", power: "150", duration: "34" };

describe("the Price band cards", () => {
  it("show what each band would cost, the right one selected", () => {
    expect(bandCards(emptyDoc(), draft({ publicKwh: "38,4", details: PRE_UFC }))).toEqual({
      title: "Pásmo: ceník PRE START, platí od 1. 12. 2025",
      cards: [
        { band: "AC", selected: false, amount: "≈ 345,60 Kč", terms: "9 Kč/kWh · 180 min zdarma, pak 1 Kč/min", over: null },
        { band: "DC", selected: false, amount: "≈ 460,80 Kč", terms: "12 Kč/kWh · 60 min zdarma, pak 2 Kč/min", over: null },
        { band: "UFC", selected: true, amount: "≈ 545,60 Kč", terms: "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min", over: "z toho 4 min navíc = 8,00 Kč" },
      ],
      hint: null,
      freeMinutes: null,
    });
  });

  it("wait for the kWh with –", () => {
    const cards = bandCards(emptyDoc(), draft({ details: PRE_UFC }))!;

    expect(cards.cards.map((card) => card.amount)).toEqual(["–", "–", "–"]);
    expect(cards.hint).toBeNull();
  });

  it("without a Duration ask for it, or offer the free minutes", () => {
    const cards = bandCards(emptyDoc(), draft({ publicKwh: "38,4", details: { ...PRE_UFC, duration: "" } }))!;

    expect(cards.cards.map((card) => card.amount)).toEqual(["–", "–", "–"]);
    expect(cards.hint).toBe("Zadejte dobu: po 30 min se platí 2 Kč/min.");
    expect(cards.freeMinutes).toEqual({ label: "do 30 min (zdarma)", duration: "30" });
    expect(logged({ operator: "PRE", power: "150", duration: cards.freeMinutes!.duration }).amount).toBe(140);
  });

  it("ask for no Duration without a minute fee", () => {
    expect(bandCards(emptyDoc(), draft({ publicKwh: "30", details: { operator: "Shell" } }))).toEqual({
      title: "Pásmo: ceník Shell Recharge, bez uvedeného data",
      cards: [{ band: "DC", selected: true, amount: "≈ 450,00 Kč", terms: "15 Kč/kWh · poplatek za minuty neuvádí", over: null }],
      hint: null,
      freeMinutes: null,
    });
  });

  it("ask for a band when none is preselected", () => {
    const cards = bandCards(emptyDoc(), draft({ publicKwh: "10", details: { operator: "PRE" } }))!;

    expect(cards.cards.some((card) => card.selected)).toBe(false);
    expect(cards.hint).toBe(PICK_BAND);
  });

  it("have none selected while an amount is entered, 0 too", () => {
    for (const amount of ["500", "0"]) {
      const cards = bandCards(emptyDoc(), draft({ publicKwh: "38,4", amount, details: { ...PRE_UFC, duration: "" } }))!;
      expect(cards.cards.map((card) => card.selected)).toEqual([false, false, false]);
      expect(cards).toMatchObject({ hint: null, freeMinutes: null });
    }
  });

  it("name both ends of a Price list that ends", () => {
    expect(bandCards(emptyDoc(), draft({ details: { operator: "ČEZ" } }))!.title).toBe("Pásmo: ceník ČEZ Basic, platí 1. 11. 2026 – 31. 12. 2026");
  });

  it("say there's no Price list, unless the amount is entered", () => {
    const ionity = { details: { operator: "Ionity" } };

    expect(bandCards(emptyDoc(), draft(ionity))).toEqual({ title: null, cards: [], hint: "Ceník Ionity nemám. Zadejte částku.", freeMinutes: null });
    expect(bandCards(emptyDoc(), draft({ ...ionity, date: "2026-10-01", details: { operator: "ČEZ" } }))!.hint).toBe(
      "Pro 1. 10. 2026 ceník ČEZ nemám. Zadejte částku.",
    );
    expect(bandCards(emptyDoc(), draft({ ...ionity, amount: "300" }))).toBeNull();
  });

  it("don't show without an Operator, on Doma or without a valid date", () => {
    expect(bandCards(emptyDoc(), draft({ publicKwh: "10" }))).toBeNull();
    expect(bandCards(emptyDoc(), draft({ kind: "home", details: PRE_UFC }))).toBeNull();
    expect(bandCards(emptyDoc(), draft({ date: "", details: PRE_UFC }))).toBeNull();
  });
});

describe("a picked Price band", () => {
  const picked = withReceiptDraftEdit(draft({ publicKwh: "10", amount: "500", details: PRE_UFC }), { band: "AC" });
  const selected = (edited: ReceiptDraft): string | undefined => bandCards(emptyDoc(), edited)!.cards.find((card) => card.selected)?.band;

  it("replaces the preselected one and the entered amount", () => {
    expect(selected(picked)).toBe("AC");
    expect(logPreview(emptyDoc(), picked, testContext())).toMatchObject({ canLog: true, cost: 90, estimate: true });
  });

  it("stays when anything else changes", () => {
    const edited = withReceiptDraftEdit(picked, { publicKwh: "20", note: "x", details: { ...picked.details, place: "Humpolec", duration: "50" } });

    expect(selected(edited)).toBe("AC");
  });

  it.each([
    ["Rated power", { details: { ...picked.details, power: "50" } }, "DC"],
    ["Operator", { details: { ...picked.details, operator: "ČEZ" } }, "od 150 kW"],
    ["date", { date: "2026-12-16" }, "UFC"],
  ])("goes when the %s changes", (_, change, preselected) => {
    expect(selected(withReceiptDraftEdit(picked, change))).toBe(preselected);
  });

  it("goes when a Receipt changes the date", () => {
    const line = (text: string, top: number) => ({ text, box: { left: 60, top, right: 600, bottom: top + 40 } });
    const receipt = { pages: [{ width: 1080, height: 2400, lines: [line("Datum 1. 12. 2026", 100), line("Energie 20,00 kWh", 200)] }] };
    const filled = fillFromReceipt(emptyDoc(), { ...picked, date: "2027-01-15" }, receipt, testContext().now);

    expect(filled).toMatchObject({ ok: true, draft: { date: "2026-12-01", band: undefined } });
  });
});

describe("the bar of free minutes", () => {
  const minutes = (details: Partial<PublicDetailsDraft>, fields: Partial<ReceiptDraft> = {}) =>
    logPreview(emptyDoc(), draft({ publicKwh: "38,4", ...fields, details: { ...PRE_UFC, ...details } }), testContext()).minutes;

  it("ends with the free minutes while there are some left", () => {
    expect(minutes({ duration: "15" })).toEqual({
      segments: [{ to: 0.5, look: "lit" }],
      labels: [{ text: "30 min zdarma", at: 1 }],
    });
  });

  it("is full with the free minutes used up", () => {
    expect(minutes({ duration: "30" })).toEqual({
      segments: [{ to: 1, look: "lit" }],
      labels: [{ text: "30 min zdarma", at: 1 }],
    });
  });

  it("goes on with the minutes over, every started one counted", () => {
    expect(minutes({ duration: "0:39:10" })).toEqual({
      segments: [{ to: 0.75, look: "lit" }, { to: 1, look: "over" }],
      labels: [{ text: "30 min zdarma", at: 0.75 }, { text: "10 min navíc", at: 1, over: true }],
    });
  });

  it("is by the picked Price band", () => {
    expect(minutes({ duration: "90" }, { band: "AC" })).toEqual({
      segments: [{ to: 0.5, look: "lit" }],
      labels: [{ text: "180 min zdarma", at: 1 }],
    });
  });

  it("doesn't wait for the kWh", () => {
    expect(minutes({ duration: "15" }, { publicKwh: "" })).toMatchObject({ segments: [{ to: 0.5, look: "lit" }] });
  });

  it("shows only the minutes over when none are free", () => {
    const band: PriceBand = { name: "DC", current: null, minKw: null, maxKw: null, pricePerKwh: 10, freeMinutes: 0, feePerMinute: 2 };
    const list: PriceList = { operator: "PRE", plan: "START", monthlyFee: 0, planNote: "", validFrom: "2026-01-01", validTo: null, source: null, bands: [band] };
    const typed = draft({ details: { ...PRE_UFC, duration: "4" } });

    expect(logPreview(emptyDoc({ priceLists: [list] }), typed, testContext()).minutes).toEqual({
      segments: [{ to: 1, look: "over" }],
      labels: [{ text: "4 min navíc", at: 1, over: true }],
    });
  });

  it.each([
    ["a Duration", { duration: "" }, {}],
    ["a valid Duration", { duration: "abc" }, {}],
    ["a Price band", { power: "" }, {}],
    ["a minute fee", { operator: "Shell" }, {}],
    ["a Price list", { operator: "Ionity" }, {}],
    ["an Estimate, the amount entered", {}, { amount: "500" }],
    ["Veřejně", {}, { kind: "home" }],
  ] as const)("isn't there without %s", (_case, details, fields) => {
    expect(minutes(details, fields)).toBeNull();
  });
});

describe("an Estimate on screen", () => {
  it("is marked in the preview", () => {
    expect(logPreview(emptyDoc(), draft({ publicKwh: "38,4", details: PRE_UFC }), testContext())).toEqual({
      canLog: true,
      kwh: 38.4,
      price: 545.6 / 38.4,
      cost: 545.6,
      estimate: true,
      battery: null,
      minutes: { segments: [{ to: 30 / 34, look: "lit" }, { to: 1, look: "over" }], labels: [{ text: "30 min zdarma", at: 30 / 34 }, { text: "4 min navíc", at: 1, over: true }] },
      problem: null,
      invalid: [],
    });
  });

  it.each([
    ["a Price list", { operator: "Ionity" }, "Ceník Ionity nemám. Zadejte částku."],
    ["a Price band", { operator: "PRE" }, "Vyberte pásmo ceníku, nebo zadejte částku."],
    ["the Duration", { ...PRE_UFC, duration: "" }, "Zadejte dobu: po 30 min se platí 2 Kč/min."],
    ["a valid Duration", { ...PRE_UFC, duration: "abc" }, "Dobu zadejte v minutách (34) nebo jako 1:55 či 0:34:10."],
  ])("says what it needs: %s", (_case, details, problem) => {
    expect(logPreview(emptyDoc(), draft({ publicKwh: "10", details }), testContext())).toMatchObject({ canLog: false, cost: null, estimate: false, problem });
  });

  it.each([
    ["Duration and Rated power", { details: { ...PRE_UFC, duration: "abc", power: "0" } }, ["power", "duration"]],
    ["Idle amount", { idle: "-1", details: PRE_UFC }, ["idle"]],
    ["Idle amount, but it isn't used with an amount entered", { idle: "-1", amount: "500", details: PRE_UFC }, []],
    ["nothing, only missing", { idle: "", details: { operator: "PRE" } }, []],
  ])("says which of its fields are invalid: %s", (_case, fields, invalid) => {
    expect(logPreview(emptyDoc(), draft({ publicKwh: "10", ...fields }), testContext()).invalid).toEqual(invalid);
  });

  it("is marked in the toast, an entered amount isn't", () => {
    expect(loggedToast(logged({ ...PRE_UFC, kwh: "38,4" }))).toBe("Zapsáno veřejně: 38,40 kWh · ≈ 545,60 Kč (odhad)");
    expect(loggedToast(logged({ ...PRE_UFC, kwh: "38,4", amount: "545,6" }))).toBe("Zapsáno veřejně: 38,40 kWh · 545,60 Kč");
  });

  it("is marked in the month detail and counts in the Month total", () => {
    const estimated = log({ ...PRE_UFC, kwh: "38,4" });
    if (!estimated.ok) throw new Error(estimated.error);
    const both = log({ kwh: "10", amount: "100" }, estimated.doc);
    if (!both.ok) throw new Error(both.error);
    const detail = monthDetail(both.doc, "2026-12");

    expect(detail.sessions[0]).toMatchObject({ costText: "≈ 545,60 Kč", estimate: true, detail: "38,40 kWh · 14,21 Kč/kWh · PRE · 150 kW" });
    expect(detail.sessions[1]).toMatchObject({ costText: "100,00 Kč", detail: "10,00 kWh · 10,00 Kč/kWh" });
    expect(detail.total).toBeCloseTo(645.6, 10);
  });

  it("is in the Statement like the same amount entered (spec case 60)", () => {
    const csv = (typed: Typed) => {
      const result = log(typed);
      if (!result.ok) throw new Error(result.error);
      return statement(result.doc, "2026-12");
    };

    expect(csv({ ...PRE_UFC, kwh: "38,4" })).toEqual(csv({ ...PRE_UFC, kwh: "38,4", amount: "545,6" }));
  });
});

describe("an Estimate in the Session editor", () => {
  /** A document with one Estimate: 38,40 kWh at PRE UFC for 34 minutes on 2026-12-15, 545,60 Kč. */
  function estimated(typed: Typed = {}): { doc: Doc; draft: SessionEditDraft } {
    const result = log({ ...PRE_UFC, kwh: "38,4", ...typed });
    if (!result.ok) throw new Error(result.error);
    return { doc: result.doc, draft: sessionEditDraft(result.doc, "id-1")! };
  }

  function saved(doc: Doc, draft: SessionEditDraft) {
    const result = editSession(doc, editSessionInput(draft), testContext());
    if (!result.ok) throw new Error(`rejected: ${result.error}`);
    return result.doc.sessions[0]!;
  }

  const withDetails = (draft: SessionEditDraft, details: Partial<PublicDetailsDraft>): SessionEditDraft => ({
    ...draft,
    details: { ...draft.details, ...details },
  });

  /** The Price list the Estimate came from has changed since. */
  const repriced = (doc: Doc): Doc => ({
    ...doc,
    settings: { ...doc.settings, priceLists: [priceList({ bands: [band({ name: "UFC", pricePerKwh: 20 })] })] },
  });

  const updated = testContext().now.toISOString();

  it("opens with the amount empty, as it isn't an entered one", () => {
    expect(estimated().draft).toMatchObject({ amount: "", idle: "" });
  });

  it("stays the same Estimate when saved unchanged or with another note or Place, even after the Price list changed", () => {
    const { doc, draft } = estimated({ idle: "40" });
    const [session] = doc.sessions;

    expect(saved(repriced(doc), draft)).toEqual({ ...session, updated });
    expect(saved(repriced(doc), withDetails({ ...draft, note: "x" }, { place: "Humpolec" }))).toEqual({
      ...session,
      note: "x",
      place: "Humpolec",
      updated,
    });
  });

  it("is replaced by a typed amount, 0 too", () => {
    const { doc, draft } = estimated({ idle: "40" });

    for (const [typed, amount] of [["512,3", 512.3], ["0", 0]] as const) {
      expect(saved(doc, withDraftField(draft, "amount", typed))).toMatchObject({
        amount,
        idle: null,
        pricing: null,
        estimate: false,
        duration: 2040,
      });
    }
  });

  it("is recalculated by its own terms when the kWh or Duration change, even after the Price list changed", () => {
    const { doc, draft } = estimated();
    const { pricing } = logged({ ...PRE_UFC, kwh: "38,4" });

    expect(saved(repriced(doc), withDraftField(draft, "publicKwh", "10"))).toMatchObject({ amount: 148, pricing, estimate: true });
    expect(saved(repriced(doc), withDetails(draft, { duration: "0:34:10" }))).toMatchObject({ amount: 547.6, pricing, estimate: true });
  });

  it("can't lose its Duration without an amount", () => {
    const { doc, draft } = estimated();

    expect(editSession(doc, editSessionInput(withDetails(draft, { duration: "" })), testContext())).toEqual({
      ok: false,
      error: "Zadejte dobu: po 30 min se platí 2 Kč/min.",
      onCards: true,
    });
  });

  it("takes the Price list valid on the date when the Operator, Rated power or date change", () => {
    const { doc, draft } = estimated({ kwh: "10" });

    expect(saved(doc, withDetails(draft, { power: "50" }))).toMatchObject({ amount: 120, pricing: { band: "DC" }, estimate: true });
    const cez = withDetails(draft, { operator: "ČEZ" });
    expect(saved(doc, cez)).toMatchObject({ amount: 159, pricing: { priceList: "ČEZ Basic", band: "od 150 kW" } });
    expect(saved(doc, { ...cez, date: "2027-01-01" })).toMatchObject({ amount: 170, pricing: { band: "od 149 kW" } });
    expect(saved(repriced(doc), { ...draft, date: "2026-12-16" })).toMatchObject({ amount: 208, pricing: { pricePerKwh: 20 } });
    expect(editSession(doc, editSessionInput(withDetails(draft, { operator: "Ionity" })), testContext())).toEqual({
      ok: false,
      error: "Ceník Ionity nemám. Zadejte částku.",
      onCards: true,
    });
  });

  it("selects the band again when the date changes, as in Zápis", () => {
    const byPower = estimated({ kwh: "10", band: "AC" });
    expect(saved(byPower.doc, { ...byPower.draft, date: "2026-12-16" })).toMatchObject({ amount: 148, pricing: { band: "UFC" } });

    const { doc, draft } = estimated({ kwh: "10", power: "", band: "UFC" });
    const moved = { ...draft, date: "2026-12-16" };
    expect(editSession(doc, editSessionInput(moved), testContext())).toEqual({ ok: false, error: PICK_BAND, onCards: true });
    expect(saved(doc, { ...moved, band: "UFC" })).toMatchObject({ date: "2026-12-16", amount: 148, pricing: { band: "UFC" } });
  });

  it("takes a band picked in the editor", () => {
    const { doc, draft } = estimated({ kwh: "10" });

    expect(saved(doc, { ...draft, band: "AC" })).toMatchObject({ amount: 90, pricing: { band: "AC" }, estimate: true });
  });

  it("is marked in the impact, only on the side that is an Estimate", () => {
    const { doc, draft } = estimated();
    const impact = (changed: SessionEditDraft, from = doc) => sessionEditImpact(from, editSessionInput(changed), testContext());
    const before = { kind: "public", cost: 545.6, estimate: true, kwh: 38.4 };

    expect(impact(withDraftField(draft, "publicKwh", "10"))).toMatchObject({ before, after: { cost: 148, estimate: true, kwh: 10 } });
    expect(impact(withDraftField(draft, "amount", "512,3"))).toMatchObject({ before, after: { cost: 512.3, estimate: false, kwh: 38.4 } });
    expect(impact(withDraftField(draft, "amount", "0"))).toMatchObject({ before, after: { cost: 0, estimate: false } });
    expect(impact(withDraftField(draft, "publicKwh", ""))).toMatchObject({ ok: false, before });

    const priced = { ...doc, settings: { ...doc.settings, price: 4 } };
    expect(impact(withDraftKind(priced, draft, "home"), priced)).toMatchObject({ before, after: { kind: "home", cost: 153.6, estimate: false } });
  });

  it("is marked in the cost before the edit", () => {
    const { doc, draft } = estimated();
    const previous = (changed: SessionEditDraft) => previousCostText(sessionEditImpact(doc, editSessionInput(changed), testContext()), changed.kind);

    expect(previous(withDraftField(draft, "publicKwh", "10"))).toBe("předtím ≈ 545,60 Kč");
    expect(previous(withDraftKind(doc, draft, "home"))).toBe("předtím Veřejně ≈ 545,60 Kč");
    expect(previous(withDraftEdit(draft, { confirmed: true }))).toBe("beze změny");
  });

  it("survives Public → Home → Public", () => {
    const { doc, draft } = estimated({ idle: "40" });
    const back = withDraftKind(doc, withDraftKind(doc, draft, "home"), "public");

    expect(saved(doc, back)).toEqual({ ...doc.sessions[0], updated });
  });

  it("is also what a Home Session switched to Public without an amount gets", () => {
    const home = emptyDoc({ price: 4 });
    const result = logSession(home, { date: "2026-12-15", note: "", inputs: { mode: "kwh", kwh: "10" } }, testContext());
    if (!result.ok) throw new Error(result.error);
    const draft = withDetails(withDraftKind(result.doc, sessionEditDraft(result.doc, "id-1")!, "public"), PRE_UFC);

    expect(saved(result.doc, draft)).toMatchObject({ kind: "public", amount: 148, estimate: true });
  });

  it("never replaces an entered amount that is deleted", () => {
    const { doc, draft } = estimated({ amount: "500" });

    expect(editSession(doc, editSessionInput(withDraftField(draft, "amount", "")), testContext())).toEqual({
      ok: false,
      error: "Zadejte zaplacenou částku.",
    });
  });
});
