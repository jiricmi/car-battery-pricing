import { describe, expect, it } from "vitest";
import {
  bandCards,
  emptyPublicDetails,
  loadDocument,
  logSession,
  operatorPage,
  operatorPriceListRows,
  pickPlan,
  restoreBackup,
  serializeDocument,
  type CommandContext,
  type Doc,
  type PriceList,
} from "./index.ts";

const on = (year: number, month: number, day: number): CommandContext => ({
  now: new Date(year, month - 1, day, 12),
  newId: () => "id",
});

function docWith(settings: Partial<Doc["settings"]> = {}): Doc {
  const loaded = loadDocument(null, on(2026, 12, 15));
  if (!loaded.ok) throw new Error("the default document always loads");
  return { ...loaded.doc, settings: { ...loaded.doc.settings, ...settings } };
}

describe("the Operators in Ceníky veřejného nabíjení", () => {
  const row = (operator: string, doc: Doc, { now }: CommandContext) =>
    operatorPriceListRows(doc, now).find((candidate) => candidate.operator === operator);

  it("are shown with their Plan, prices, validity and upcoming Price list", () => {
    expect(operatorPriceListRows(docWith(), on(2026, 12, 15).now)).toEqual([
      { operator: "PRE", name: "PRE START", prices: "9 / 12 / 14 Kč/kWh", validity: "platí od 1. 12. 2025", upcoming: null },
      { operator: "E.ON", name: "E.ON Drive", prices: "9,50 / 9,50 / 13 / 16,90 Kč/kWh", validity: "platí od 1. 12. 2026", upcoming: null },
      {
        operator: "ČEZ",
        name: "ČEZ Basic",
        prices: expect.stringMatching(/ Kč\/kWh$/),
        validity: "platí 1. 11. 2026 – 31. 12. 2026",
        upcoming: "Nový ceník od 1. 1. 2027",
      },
      { operator: "Shell", name: "Shell Recharge", prices: "15 Kč/kWh", validity: "bez uvedeného data", upcoming: null },
    ]);
  });

  it("show an Operator whose Plan has no Price list valid today", () => {
    expect(row("ČEZ", docWith(), on(2026, 10, 15))).toMatchObject({
      prices: null,
      validity: "Dnes žádný ceník neplatí",
      upcoming: "Nový ceník od 1. 11. 2026",
    });
  });

  it("are on the picked Plan", () => {
    expect(row("PRE", docWith({ plans: { PRE: "SILVER" } }), on(2026, 12, 15))).toMatchObject({
      name: "PRE SILVER",
      prices: "8 / 11 / 13 Kč/kWh",
      validity: "platí od 1. 12. 2025",
    });
  });
});

describe("an Operator's page", () => {
  const page = (operator: string, { now } = on(2026, 12, 15), doc = docWith()) => operatorPage(doc, operator, now);

  it("offers the Plans with their monthly fee and shows the picked one's note", () => {
    expect(page("PRE")).toMatchObject({
      plans: [
        { plan: "START", label: "START", selected: true },
        { plan: "SILVER", label: "SILVER", selected: false },
        { plan: "GOLD", label: "GOLD · 150 Kč/měs.", selected: false },
        { plan: "NIGHT", label: "NIGHT · 300 Kč/měs.", selected: false },
        { plan: "PLATINUM", label: "PLATINUM · 300 Kč/měs.", selected: false },
      ],
      planNote: "Bez smlouvy na energie s PRE, zdarma.",
    });
    expect(page("PRE", undefined, docWith({ plans: { PRE: "GOLD" } })).planNote).toBe(
      "150 Kč měsíčně, jen se smlouvou na elektřinu nebo plyn s PRE.",
    );
  });

  it("offers no Plans when there's only one", () => {
    expect(page("Shell")).toMatchObject({ plans: [], planNote: expect.stringContaining("Platba kartou") });
  });

  it("offers the only Plan when the document is on an unknown one", () => {
    expect(page("Shell", undefined, docWith({ plans: { Shell: "Zrušený" } }))).toEqual({
      plans: [{ plan: "Recharge", label: "Recharge", selected: false }],
      planNote: null,
      versions: [],
    });
  });

  it("takes the fee and note valid today, not those of a later Price list", () => {
    const later: PriceList = {
      operator: "PRE",
      plan: "GOLD",
      monthlyFee: 200,
      planNote: "Dražší.",
      validFrom: "2027-06-01",
      validTo: null,
      source: null,
      bands: [{ name: "AC", current: "AC", minKw: null, maxKw: null, pricePerKwh: 8, freeMinutes: 0, feePerMinute: 0 }],
    };
    const doc = docWith({ plans: { PRE: "GOLD" }, priceLists: [later] });
    const gold = (day: CommandContext) => page("PRE", day, doc).plans.find(({ plan }) => plan === "GOLD")!.label;

    expect(gold(on(2027, 5, 31))).toBe("GOLD · 150 Kč/měs.");
    expect(gold(on(2027, 6, 1))).toBe("GOLD · 200 Kč/měs.");
  });

  it.each([
    [on(2026, 10, 31), ["bude platit", "bude platit"]],
    [on(2026, 12, 31), ["bude platit", "platí teď"]],
    [on(2027, 1, 1), ["platí teď", "už neplatí"]],
  ])("lists the Plan's Price lists newest first, by what is valid on the day", (day, states) => {
    const { versions } = page("ČEZ", day);

    expect(versions.map((version) => version.validity)).toEqual(["platí od 1. 1. 2027", "platí 1. 11. 2026 – 31. 12. 2026"]);
    expect(versions.map((version) => version.state)).toEqual(states);
  });

  it("shows the terms of each Price band, and night rates apart", () => {
    expect(page("PRE").versions[0]!.bands).toEqual([
      { name: "AC", price: "9 Kč/kWh", terms: "180 min zdarma, pak 1 Kč/min", night: null },
      { name: "DC", price: "12 Kč/kWh", terms: "60 min zdarma, pak 2 Kč/min", night: null },
      { name: "UFC", price: "14 Kč/kWh", terms: "30 min zdarma, pak 2 Kč/min", night: null },
    ]);
    const [ac, , upTo200] = page("E.ON").versions[0]!.bands;
    expect(ac!.night).toBe("V noci 20:00–08:00: 8 Kč/kWh, bez poplatku za minuty");
    expect(upTo200!.night).toBe("V noci 20:00–08:00: 10 Kč/kWh, 2 Kč/min");
  });
});

describe("picking a Plan", () => {
  const ctx = on(2026, 12, 15);
  const publicDraft = { kind: "public" as const, mode: "pct" as const, date: "2026-12-15", p1: "", p2: "", start: "", end: "", kwh: "", publicKwh: "10", amount: "", note: "", details: { ...emptyPublicDetails(), operator: "PRE", power: "150", duration: "34" } };
  function picked(doc: Doc, plan: string): Doc {
    const result = pickPlan(doc, { operator: "PRE", plan }, ctx);
    if (!result.ok) throw new Error(result.error);
    return result.doc;
  }

  it("changes the cards in Zápis", () => {
    const before = docWith();
    const after = picked(before, "GOLD");

    expect(bandCards(before, publicDraft)?.title).toBe("Pásmo: ceník PRE START, platí od 1. 12. 2025");
    expect(bandCards(after, publicDraft)?.title).toBe("Pásmo: ceník PRE GOLD, platí od 1. 12. 2025");
  });

  it("never changes a logged Session", () => {
    const { date, note, details } = publicDraft;
    const logged = logSession(docWith(), { date, note, inputs: { kind: "public", kwh: "10", amount: "", details } }, ctx);
    if (!logged.ok) throw new Error(logged.error);

    expect(logged.doc.sessions[0]).toMatchObject({ amount: 148, pricing: { priceList: "PRE START" } });
    expect(picked(logged.doc, "GOLD").sessions).toEqual(logged.doc.sessions);
  });

  it("is restored from a Backup, other Operators' Plans included", () => {
    const text = serializeDocument(picked(docWith({ plans: { "ČEZ": "Premium" } }), "GOLD"));
    const restored = restoreBackup(docWith(), { text }, ctx);

    expect(restored).toMatchObject({ ok: true, doc: { settings: { plans: { "ČEZ": "Premium", PRE: "GOLD" } } } });
  });

  it("rejects a Plan the Operator doesn't have", () => {
    expect(pickPlan(docWith(), { operator: "PRE", plan: "Basic" }, ctx)).toEqual({ ok: false, error: "Tarif PRE Basic neznám." });
  });
});
