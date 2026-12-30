import { describe, expect, it } from "vitest";
import { bundledPriceLists, DEFAULT_PLANS, loadDocument, operatorGroups, serializeDocument, type PriceList } from "./index.ts";

const ctx = { now: new Date(2026, 11, 14), newId: () => "id" };

function emptyDoc() {
  const loaded = loadDocument(null, ctx);
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

const lists = bundledPriceLists();
const name = ({ operator, plan, validFrom }: PriceList): string => `${operator} ${plan} ${validFrom}`;
const isDay = (day: string): boolean => new Date(`${day}T00:00:00Z`).toISOString().startsWith(day);

describe("the bundled Price lists (spec case 61)", () => {
  it("are those of PRE, E.ON, ČEZ and Shell", () => {
    expect(lists.map(name)).toEqual([
      "PRE START 2025-12-01",
      "PRE SILVER 2025-12-01",
      "PRE GOLD 2025-12-01",
      "PRE NIGHT 2025-12-01",
      "PRE PLATINUM 2025-12-01",
      "E.ON Drive 2026-12-01",
      "ČEZ Basic 2026-11-01",
      "ČEZ Basic 2027-01-01",
      "ČEZ Standard 2026-11-01",
      "ČEZ Standard 2027-01-01",
      "ČEZ Premium 2026-11-01",
      "ČEZ Premium 2027-01-01",
      "Shell Recharge null",
    ]);
  });

  it("have exactly the shape a document accepts", () => {
    const doc = emptyDoc();
    const stored = loadDocument(serializeDocument({ ...doc, settings: { ...doc.settings, priceLists: lists } }), ctx);

    expect(stored).toMatchObject({ ok: true, doc: { settings: { priceLists: lists } } });
  });

  it.each(lists.map((list) => [name(list), list] as const))("%s has sensible values", (_, list) => {
    expect(operatorGroups(emptyDoc()).czech.map((operator) => operator.name)).toContain(list.operator);
    expect(list.source).toMatch(/^https:\/\//);
    expect(list.monthlyFee).toBeGreaterThanOrEqual(0);
    for (const day of [list.validFrom, list.validTo]) if (day !== null) expect(isDay(day)).toBe(true);
    expect(new Set(list.bands.map((band) => band.name)).size).toBe(list.bands.length);
    expect(list.bands.length).toBeGreaterThan(0);
    for (const band of list.bands) {
      expect(band.name).not.toBe("");
      expect(band.pricePerKwh).toBeGreaterThan(0);
      expect(band.pricePerKwh).toBeLessThan(30);
      expect(Number.isInteger(band.freeMinutes) && band.freeMinutes >= 0).toBe(true);
      expect(band.feePerMinute).toBeGreaterThanOrEqual(0);
      expect(band.minKw ?? 0).toBeLessThanOrEqual(band.maxKw ?? Infinity);
      for (const kw of [band.minKw, band.maxKw]) if (kw !== null) expect(kw * 10).toBeCloseTo(Math.round(kw * 10), 9);
      if (band.night) for (const time of [band.night.from, band.night.to]) expect(time).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
    }
  });

  it("never overlap within one Plan", () => {
    for (const { operator, plan } of lists) {
      const versions = lists.filter((list) => list.operator === operator && list.plan === plan);
      const sorted = versions.sort((a, b) => (a.validFrom ?? "").localeCompare(b.validFrom ?? ""));
      sorted.slice(1).forEach((next, i) => {
        const before = sorted[i]!;
        expect((before.validTo ?? "9999") < next.validFrom!, `${name(before)} ends before ${name(next)}`).toBe(true);
      });
    }
  });

  it("have a default Plan for every Operator, and that Plan exists", () => {
    expect(DEFAULT_PLANS).toEqual({ PRE: "START", "E.ON": "Drive", "ČEZ": "Basic", Shell: "Recharge" });
    expect(new Set(lists.map((list) => list.operator))).toEqual(new Set(Object.keys(DEFAULT_PLANS)));
    for (const [operator, plan] of Object.entries(DEFAULT_PLANS)) {
      expect(lists.some((list) => list.operator === operator && list.plan === plan)).toBe(true);
    }
  });
});
