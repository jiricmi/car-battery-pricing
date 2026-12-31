import { describe, expect, it } from "vitest";
import {
  bundledPriceLists,
  emptyPublicDetails,
  loadDocument,
  logSession,
  operatorRates,
  operatorsWithPriceList,
  type CommandContext,
  type Doc,
  type PriceList,
} from "./index.ts";

const at = (day: number, hour: number, minute = 0, month = 12, year = 2026): Date => new Date(year, month - 1, day, hour, minute, 40);

const context: CommandContext = { now: at(15, 12), newId: () => "id" };

function docWith(settings: Partial<Doc["settings"]> = {}): Doc {
  const loaded = loadDocument(null, context);
  if (!loaded.ok) throw new Error("the default document always loads");
  return { ...loaded.doc, settings: { ...loaded.doc.settings, ...settings } };
}

function charged(doc: Doc, operator: string): Doc {
  const details = { ...emptyPublicDetails(), operator };
  const inputs = { kind: "public", kwh: "10", amount: "100", details } as const;
  const result = logSession(doc, { date: "2026-12-10", note: "", inputs }, context);
  if (!result.ok) throw new Error(result.error);
  return result.doc;
}

/** Name, price and free-until time of every band. */
const brief = (operator: string, now: Date, doc = docWith()) =>
  operatorRates(doc, operator, now).bands.map(({ name, price, free }) => [name, price, free?.until ?? null]);

describe("the Operators in Ceníky", () => {
  it("are those with a Price list, in the fixed order until one is used", () => {
    expect(operatorsWithPriceList(docWith())).toEqual(["ČEZ", "PRE", "E.ON", "Shell"]);
  });

  it("start with the most used one", () => {
    const doc = ["E.ON", "Shell", "Shell", "Ionity", "Ionity", "Ionity"].reduce(charged, docWith());
    expect(operatorsWithPriceList(doc)).toEqual(["Shell", "E.ON", "ČEZ", "PRE"]);
  });
});

describe("what an Operator charges now", () => {
  it("is a price and a free time for each Price band", () => {
    expect(operatorRates(docWith(), "PRE", at(15, 14))).toEqual({
      plan: "START",
      bands: [
        { name: "AC", price: "9", change: null, free: { until: "17:00", terms: "3 h, pak 1 Kč/min" }, minutes: null },
        { name: "DC", price: "12", change: null, free: { until: "15:00", terms: "60 min, pak 2 Kč/min" }, minutes: null },
        { name: "UFC", price: "14", change: null, free: { until: "14:30", terms: "30 min, pak 2 Kč/min" }, minutes: null },
      ],
      upcoming: null,
      warning: null,
    });
  });

  it("changes to the night rate, with no minute fee up to 100 kW", () => {
    const { bands } = operatorRates(docWith(), "E.ON", at(15, 19));
    expect(bands[1]).toEqual({
      name: "DC do 100 kW",
      price: "9,50",
      change: "od 20:00 8 Kč/kWh",
      free: { until: "zítra 8:00", terms: "13 h, pak 2 Kč/min" },
      minutes: null,
    });
    expect(bands[2]!.free!.until).toBe("20:00");
  });

  it("is the night rate at night", () => {
    expect(brief("E.ON", at(15, 21))).toEqual([
      ["AC do 100 kW", "8", "zítra 8:00"],
      ["DC do 100 kW", "8", "zítra 8:00"],
      ["101–200 kW", "10", "22:00"],
      ["201–400 kW", "12", "21:30"],
    ]);
    expect(operatorRates(docWith(), "E.ON", at(15, 21)).bands[0]!.change).toBe("noční sazba, od zítra 8:00 9,50 Kč/kWh");
  });

  it("counts free minutes at night too", () => {
    const dc = operatorRates(docWith(), "E.ON", at(15, 7)).bands[1]!;
    expect(dc).toMatchObject({ price: "8", change: "noční sazba, od 8:00 9,50 Kč/kWh", free: { until: "9:00" } });
  });

  it("switches exactly at the start and the end of the night", () => {
    const price = (hour: number, minute: number) => brief("E.ON", at(15, hour, minute))[0]![1];
    expect([price(19, 59), price(20, 0), price(7, 59), price(8, 0)]).toEqual(["9,50", "8", "8", "9,50"]);
  });

  it("shows no price change when only the minute fee changes", () => {
    const ac = operatorRates(docWith({ plans: { PRE: "NIGHT" } }), "PRE", at(15, 21)).bands[0]!;
    expect(ac).toMatchObject({ price: "8", change: null, free: { until: "zítra 6:00", terms: "9 h, pak 0,50 Kč/min" } });
  });

  it("gives hours and minutes from 2 hours up", () => {
    const { bands } = operatorRates(docWith({ plans: { PRE: "NIGHT" } }), "PRE", at(15, 22, 30));
    expect(bands[0]!.free!.terms).toBe("7 h 30 min, pak 0,50 Kč/min");
    expect(operatorRates(docWith(), "ČEZ", at(15, 14)).bands[1]!.free!.terms).toBe("90 min, pak 2 Kč/min");
  });

  it("follows the Price list valid today and tells about the next one", () => {
    const last = operatorRates(docWith(), "ČEZ", at(31, 14));
    expect(last.bands.map(({ price }) => price)).toEqual(["9,90", "12,90", "15,90"]);
    expect(last.upcoming).toBe("Od 1. 1. 2027 nový ceník: 11 / 14 / 17 Kč/kWh");
    expect(last.warning).toContain("do 10 min");
    const first = operatorRates(docWith(), "ČEZ", at(1, 14, 0, 1, 2027));
    expect(first.bands.map(({ price }) => price)).toEqual(["11", "14", "17"]);
    expect(first.upcoming).toBeNull();
  });

  it("has no bands when no Price list is valid today", () => {
    expect(operatorRates(docWith(), "ČEZ", at(15, 14, 0, 10))).toMatchObject({
      plan: "Basic",
      bands: [],
      upcoming: "Od 1. 11. 2026 nový ceník: 9,90 / 12,90 / 15,90 Kč/kWh",
    });
  });

  it("has no free time without a minute fee", () => {
    expect(operatorRates(docWith(), "Shell", at(15, 14)).bands).toEqual([
      { name: "DC", price: "15", change: null, free: null, minutes: "Poplatek za minuty neuvádí." },
    ]);
  });

  it("is on the picked Plan, with the user's edits", () => {
    expect(brief("PRE", at(15, 14), docWith({ plans: { PRE: "GOLD" } }))[2]).toEqual(["UFC", "12", "14:30"]);

    const start = bundledPriceLists().find((list) => list.operator === "PRE" && list.plan === "START")!;
    const edited = (terms: Partial<PriceList["bands"][number]>): Doc =>
      docWith({ priceLists: [{ ...start, bands: start.bands.map((band) => ({ ...band, ...terms })) }] });
    expect(brief("PRE", at(15, 14), edited({ pricePerKwh: 10.5, freeMinutes: 45 }))[0]).toEqual(["AC", "10,50", "14:45"]);
    expect(operatorRates(edited({ freeMinutes: 0 }), "PRE", at(15, 14)).bands[2]).toMatchObject({
      free: null,
      minutes: "Od začátku 2 Kč/min.",
    });
    expect(brief("PRE", at(15, 14), edited({ freeMinutes: 3000 }))[0]![2]).toBe("17. 12. 2026 16:00");
  });
});
