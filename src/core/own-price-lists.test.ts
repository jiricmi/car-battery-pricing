import { describe, expect, it } from "vitest";
import {
  addPriceList,
  bandCards,
  deleteOwnPriceList,
  editPriceList,
  emptyPublicDetails,
  invalidTerms,
  isPriceListStartValid,
  loadDocument,
  logSession,
  newPriceListDraft,
  operatorPage,
  priceListDraft,
  restoreBackup,
  serializeDocument,
  type CommandContext,
  type CommandResult,
  type Doc,
  type PriceBandDraft,
  type PriceList,
  type PriceListId,
} from "./index.ts";

const on = (year: number, month: number, day: number): CommandContext => ({
  now: new Date(year, month - 1, day, 12),
  newId: () => "id",
});
const ctx = on(2026, 12, 15);

function docWith(settings: Partial<Doc["settings"]> = {}): Doc {
  const loaded = loadDocument(null, ctx);
  if (!loaded.ok) throw new Error("the default document always loads");
  return { ...loaded.doc, settings: { ...loaded.doc.settings, ...settings } };
}

function done(result: CommandResult): Doc {
  if (!result.ok) throw new Error(result.error);
  return result.doc;
}

/** The Operator's new Price list as the form offers it, with `change` typed over it. */
function draftOf(doc: Doc, operator: string, validFrom: string) {
  return { ...newPriceListDraft(doc, operator, ctx.now)!, validFrom };
}

const validities = (doc: Doc, operator: string, { now } = ctx) =>
  operatorPage(doc, operator, now).versions.map(({ validity, state, mark }) => [validity, state, mark]);

const PRE_START = { operator: "PRE", plan: "START", validFrom: "2025-12-01" };
const CEZ_BASIC = { operator: "ČEZ", plan: "Basic", validFrom: "2026-11-01" };

/** The Price list's form with `change` typed into the band named `name`. */
function typed(doc: Doc, id: PriceListId, name: string, change: Partial<PriceBandDraft>) {
  const draft = priceListDraft(doc, id)!;
  return { ...draft, bands: draft.bands.map((band) => (band.name === name ? { ...band, ...change } : band)) };
}

const edited = (doc: Doc, id: PriceListId, name: string, change: Partial<PriceBandDraft>): Doc =>
  done(editPriceList(doc, typed(doc, id, name, change), ctx));

const added = (doc: Doc, operator: string, validFrom: string): Doc =>
  done(addPriceList(doc, draftOf(doc, operator, validFrom), ctx));

/** What Zápis offers for a Public Session on the day. */
function zapis(doc: Doc, operator: string, date: string) {
  const details = { ...emptyPublicDetails(), operator, power: "150", duration: "34" };
  const cards = bandCards(doc, {
    kind: "public", mode: "pct", date, p1: "", p2: "", start: "", end: "", kwh: "", publicKwh: "10", amount: "", details,
  })!;
  return { title: cards.title, terms: cards.cards.map(({ terms }) => terms) };
}

/** `doc` with a Price list stored by an older version of the app, before a bundled one with a later or the same start. */
const storedEarlier = (priceList: PriceList): Doc =>
  done(restoreBackup(docWith(), { text: serializeDocument(docWith({ priceLists: [priceList] })) }, ctx));

const ownBasic = (validFrom: string): PriceList => ({
  operator: "ČEZ",
  plan: "Basic",
  monthlyFee: 0,
  planNote: "",
  validFrom,
  validTo: null,
  source: null,
  bands: [{ name: "vše", current: null, minKw: null, maxKw: null, pricePerKwh: 10, freeMinutes: 0, feePerMinute: 0 }],
});

describe("a new Price list", () => {
  it("starts as a copy of the current Plan's newest one", () => {
    const draft = newPriceListDraft(docWith({ plans: { "ČEZ": "Premium" } }), "ČEZ", ctx.now);

    expect(draft).toEqual({
      operator: "ČEZ",
      plan: "Premium",
      validFrom: "2027-01-02",
      bands: [
        { name: "pod 49 kW", pricePerKwh: "11", freeMinutes: "480", feePerMinute: "2" },
        { name: "49 až pod 149 kW", pricePerKwh: "12,5", freeMinutes: "90", feePerMinute: "2" },
        { name: "od 149 kW", pricePerKwh: "12,5", freeMinutes: "45", feePerMinute: "2" },
      ],
    });
  });

  it("ends the previous one the day before", () => {
    const doc = done(addPriceList(docWith(), draftOf(docWith(), "PRE", "2027-03-01"), ctx));

    expect(validities(doc, "PRE")).toEqual([
      ["platí od 1. 3. 2027", "bude platit", "vlastní"],
      ["platí 1. 12. 2025 – 28. 2. 2027", "platí teď", null],
    ]);
  });

  it("is what Zápis uses from its first day", () => {
    const doc = done(
      addPriceList(
        docWith(),
        { ...draftOf(docWith(), "Shell", "2026-12-10"), bands: [{ name: "DC", pricePerKwh: "16,50", freeMinutes: "20", feePerMinute: "0,5" }] },
        ctx,
      ),
    );

    expect(zapis(doc, "Shell", "2026-12-09")).toEqual({
      title: "Pásmo: ceník Shell Recharge, platí do 9. 12. 2026",
      terms: ["15 Kč/kWh · poplatek za minuty neuvádí"],
    });
    expect(zapis(doc, "Shell", "2026-12-10")).toEqual({
      title: "Pásmo: ceník Shell Recharge, platí od 10. 12. 2026",
      terms: ["16,50 Kč/kWh · 20 min zdarma, pak 0,50 Kč/min"],
    });
  });

  it("ends the user's previous one too, and deleting it brings the end back", () => {
    const first = added(docWith(), "PRE", "2027-03-01");
    const second = added(first, "PRE", "2027-05-01");

    expect(validities(second, "PRE").map(([validity]) => validity)).toEqual([
      "platí od 1. 5. 2027",
      "platí 1. 3. 2027 – 30. 4. 2027",
      "platí 1. 12. 2025 – 28. 2. 2027",
    ]);
    const deleted = done(deleteOwnPriceList(second, { ...PRE_START, validFrom: "2027-05-01" }, ctx));
    expect(validities(deleted, "PRE")).toEqual(validities(first, "PRE"));
  });

  it.each([
    [null, "Zadejte, od kdy ceník platí."],
    ["", "Zadejte, od kdy ceník platí."],
    ["2027-02-30", "Zadejte platné datum."],
    ["2026-12-31", "Nový ceník musí začínat později než poslední (1. 1. 2027)."],
    ["2027-01-01", "Nový ceník musí začínat později než poslední (1. 1. 2027)."],
  ])("can't start on %j", (validFrom, error) => {
    const draft = { ...newPriceListDraft(docWith(), "ČEZ", ctx.now)!, validFrom };
    expect(addPriceList(docWith(), draft, ctx)).toEqual({ ok: false, error });
  });

  it("isn't offered on a Plan without Price lists", () => {
    expect(newPriceListDraft(docWith({ plans: { Shell: "Zrušený" } }), "Shell", ctx.now)).toBeNull();
  });
});

describe("editing a Price list", () => {
  it("changes the terms of a Price band and marks it upraveno", () => {
    const doc = edited(docWith(), PRE_START, "UFC", { pricePerKwh: "14,5", freeMinutes: "45", feePerMinute: "3" });

    expect(validities(doc, "PRE")).toEqual([["platí od 1. 12. 2025", "platí teď", "upraveno"]]);
    expect(zapis(doc, "PRE", "2026-12-15").terms).toEqual([
      "9 Kč/kWh · 180 min zdarma, pak 1 Kč/min",
      "12 Kč/kWh · 60 min zdarma, pak 2 Kč/min",
      "14,50 Kč/kWh · 45 min zdarma, pak 3 Kč/min",
    ]);
  });

  it("can be repeated, and reverted to the bundled one", () => {
    const twice = edited(edited(docWith(), PRE_START, "AC", { pricePerKwh: "8" }), PRE_START, "DC", { pricePerKwh: "11" });

    expect(zapis(twice, "PRE", "2026-12-15").terms.slice(0, 2)).toEqual([
      "8 Kč/kWh · 180 min zdarma, pak 1 Kč/min",
      "11 Kč/kWh · 60 min zdarma, pak 2 Kč/min",
    ]);
    expect(twice.settings.priceLists).toHaveLength(1);
    expect(done(deleteOwnPriceList(twice, PRE_START, ctx)).settings).toEqual(docWith().settings);
  });

  it("leaves nothing behind when the terms are as bundled", () => {
    const same = editPriceList(docWith(), priceListDraft(docWith(), PRE_START)!, ctx);
    expect(done(same).settings.priceLists).toEqual([]);

    const changed = edited(docWith(), PRE_START, "AC", { pricePerKwh: "8" });
    expect(edited(changed, PRE_START, "AC", { pricePerKwh: "9,00" }).settings.priceLists).toEqual([]);
  });

  it("keeps the user's own one marked vlastní", () => {
    const doc = added(docWith(), "PRE", "2027-03-01");
    const after = edited(doc, { ...PRE_START, validFrom: "2027-03-01" }, "AC", { pricePerKwh: "20" });

    expect(validities(after, "PRE")).toEqual(validities(doc, "PRE"));
    expect(zapis(after, "PRE", "2027-03-01").terms[0]).toBe("20 Kč/kWh · 180 min zdarma, pak 1 Kč/min");
  });

  it("doesn't fix the end a later one gave it", () => {
    const doc = edited(added(docWith(), "PRE", "2027-03-01"), PRE_START, "AC", { pricePerKwh: "8" });
    const alone = done(deleteOwnPriceList(doc, { ...PRE_START, validFrom: "2027-03-01" }, ctx));

    expect(validities(alone, "PRE")).toEqual([["platí od 1. 12. 2025", "platí teď", "upraveno"]]);
  });

  it.each<[Partial<PriceBandDraft>, string]>([
    [{ pricePerKwh: "" }, "DC: Zadejte cenu za kWh."],
    [{ pricePerKwh: "0" }, "DC: Cena musí být větší než 0."],
    [{ pricePerKwh: "12,345" }, "DC: Cena může mít nejvýš 2 desetinná místa."],
    [{ freeMinutes: " " }, "DC: Zadejte minuty zdarma, nebo 0."],
    [{ freeMinutes: "hodina" }, "DC: Minuty zdarma musí být číslo, např. 30."],
    [{ freeMinutes: "-1" }, "DC: Minuty zdarma nemůžou být záporné."],
    [{ freeMinutes: "1,5" }, "DC: Minuty zdarma musí být celé číslo."],
    [{ feePerMinute: "" }, "DC: Zadejte poplatek za minutu, nebo 0."],
    [{ feePerMinute: "x" }, "DC: Poplatek za minutu musí být číslo, např. 2."],
    [{ feePerMinute: "-2" }, "DC: Poplatek za minutu nemůže být záporný."],
    [{ feePerMinute: "0,125" }, "DC: Poplatek za minutu může mít nejvýš 2 desetinná místa."],
  ])("rejects %j", (change, error) => {
    expect(editPriceList(docWith(), typed(docWith(), PRE_START, "DC", change), ctx)).toEqual({ ok: false, error });
    const draft = { ...typed(docWith(), PRE_START, "DC", change), validFrom: "2027-03-01" };
    expect(addPriceList(docWith(), draft, ctx)).toEqual({ ok: false, error });
  });

  it("rejects a Price list the app doesn't know, and deleting one that isn't the user's", () => {
    const unknown = { ...priceListDraft(docWith(), PRE_START)!, validFrom: "2024-01-01" };
    expect(editPriceList(docWith(), unknown, ctx)).toEqual({ ok: false, error: "Tento ceník PRE START neznám." });
    expect(deleteOwnPriceList(docWith(), PRE_START, ctx)).toEqual({ ok: false, error: "Tento ceník PRE START není upravený ani vlastní." });
  });
});

describe("the user's Price lists after an app update", () => {
  it("replace a bundled one that came with the same start", () => {
    const doc = storedEarlier(ownBasic("2027-01-01"));

    expect(validities(doc, "ČEZ")).toEqual([
      ["platí od 1. 1. 2027", "bude platit", "upraveno"],
      ["platí 1. 11. 2026 – 31. 12. 2026", "platí teď", null],
    ]);
    expect(zapis(doc, "ČEZ", "2027-01-01").terms).toEqual(["10 Kč/kWh · poplatek za minuty neuvádí"]);
    const reverted = done(deleteOwnPriceList(doc, { ...CEZ_BASIC, validFrom: "2027-01-01" }, ctx));
    expect(zapis(reverted, "ČEZ", "2027-01-01")).toEqual(zapis(docWith(), "ČEZ", "2027-01-01"));
  });

  it("end the day before a new bundled one starts", () => {
    expect(validities(storedEarlier(ownBasic("2026-12-10")), "ČEZ")).toEqual([
      ["platí od 1. 1. 2027", "bude platit", null],
      ["platí 10. 12. 2026 – 31. 12. 2026", "platí teď", "vlastní"],
      ["platí 1. 11. 2026 – 9. 12. 2026", "už neplatí", null],
    ]);
    // Edited while it was still valid until further notice.
    expect(validities(storedEarlier(ownBasic("2026-11-01")), "ČEZ")).toEqual([
      ["platí od 1. 1. 2027", "bude platit", null],
      ["platí 1. 11. 2026 – 31. 12. 2026", "platí teď", "upraveno"],
    ]);
  });
});

describe("the user's Price lists", () => {
  it("never change a logged Session", () => {
    const details = { ...emptyPublicDetails(), operator: "PRE", power: "150", duration: "34" };
    const logged = done(
      logSession(docWith(), { date: "2026-12-15", note: "", inputs: { kind: "public", kwh: "10", amount: "", details } }, ctx),
    );
    expect(logged.sessions[0]).toMatchObject({ amount: 148, estimate: true });

    const changed = edited(logged, PRE_START, "UFC", { pricePerKwh: "20" });
    const newer = added(changed, "PRE", "2026-12-10");
    const reverted = done(deleteOwnPriceList(newer, PRE_START, ctx));
    for (const doc of [changed, newer, reverted]) expect(doc.sessions).toEqual(logged.sessions);
  });

  it("survive a Backup round trip", () => {
    const doc = added(edited(docWith(), { ...PRE_START, operator: "E.ON", plan: "Drive", validFrom: "2026-12-01" }, "AC do 100 kW", { pricePerKwh: "9" }), "PRE", "2027-03-01");
    const restored = done(restoreBackup(docWith(), { text: serializeDocument(doc) }, ctx));

    expect(restored.settings).toEqual(doc.settings);
    expect(validities(restored, "PRE")).toEqual(validities(doc, "PRE"));
    expect(validities(restored, "E.ON")).toEqual([["platí od 1. 12. 2026", "platí teď", "upraveno"]]);
  });

  it("are rejected in a Backup when they start on a day that doesn't exist", () => {
    const text = serializeDocument(docWith({ priceLists: [ownBasic("2027-02-30")] }));
    expect(restoreBackup(docWith(), { text }, ctx)).toMatchObject({ ok: false });
  });
});

describe("the invalid fields of a Price list's form", () => {
  it.each<[Partial<PriceBandDraft>, string[]]>([
    [{}, []],
    [{ pricePerKwh: "0" }, ["pricePerKwh"]],
    [{ freeMinutes: "1,5" }, ["freeMinutes"]],
    [{ feePerMinute: "0,125" }, ["feePerMinute"]],
    [{ pricePerKwh: "x", feePerMinute: "-2" }, ["pricePerKwh", "feePerMinute"]],
  ])("with %j typed are %j", (change, invalid) => {
    expect(invalidTerms({ name: "DC", pricePerKwh: "12", freeMinutes: "60", feePerMinute: "2", ...change })).toEqual(invalid);
  });

  it("include a start that isn't later than the newest one's", () => {
    const draft = newPriceListDraft(docWith(), "ČEZ", ctx.now)!;
    expect(isPriceListStartValid(docWith(), draft)).toBe(true);
    expect(isPriceListStartValid(docWith(), { ...draft, validFrom: "2027-01-01" })).toBe(false);
  });
});
