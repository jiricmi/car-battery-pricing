import { describe, expect, it } from "vitest";
import { loadDocument, markSaved, restoreBackup, serializeDocument, type CommandContext, type Doc } from "./index.ts";

/** A fixed clock and a predictable ID generator, as the app would inject. */
function testContext(now = "2026-11-30T21:15:00.000Z"): CommandContext {
  let counter = 0;
  return { now: new Date(now), newId: () => `id-${++counter}` };
}

describe("loading the document from storage", () => {
  it("empty storage yields the v4 default document: Battery 77 kWh, 12 %, no price, no Plans or Price lists, no Sessions (spec cases 17, 33)", () => {
    const result = loadDocument(null, testContext());

    expect(result).toEqual({
      ok: true,
      empty: true,
      doc: {
        format: "car-battery-pricing",
        schemaVersion: 4,
        savedAt: "2026-11-30T21:15:00.000Z",
        settings: { price: null, battery: { cap: 77, loss: 12 }, plans: {}, priceLists: [] },
        sessions: [],
      },
    });
  });
});

/** A document using every kind of record, as a Backup from real use would. */
const fullDoc: Doc = {
  format: "car-battery-pricing",
  schemaVersion: 4,
  savedAt: "2026-12-01T07:00:00.000Z",
  settings: {
    price: 4.03,
    battery: { cap: 52, loss: 10.5 },
    plans: { PRE: "GOLD", "ČEZ": "Standard" },
    priceLists: [
      {
        operator: "PRE",
        plan: "GOLD",
        monthlyFee: 199,
        planNote: "pro časté nabíjení",
        validFrom: "2026-01-01",
        validTo: "2026-12-31",
        source: "https://example.com/cenik.pdf",
        bands: [
          {
            name: "AC",
            current: "AC",
            minKw: null,
            maxKw: 49.9,
            pricePerKwh: 8.5,
            freeMinutes: 240,
            feePerMinute: 0.5,
            night: { from: "20:00", to: "08:00", pricePerKwh: 7, feePerMinute: 0 },
          },
          { name: "UFC", current: "DC", minKw: 150, maxKw: null, pricePerKwh: 12, freeMinutes: 30, feePerMinute: 2 },
        ],
      },
      {
        operator: "Ionity",
        plan: "Direct",
        monthlyFee: 0,
        planNote: "",
        validFrom: null,
        validTo: null,
        source: null,
        bands: [{ name: "Vše", current: null, minKw: null, maxKw: null, pricePerKwh: 17, freeMinutes: 0, feePerMinute: 0 }],
      },
    ],
  },
  sessions: [
    {
      id: "s-1",
      date: "2026-11-02",
      kind: "home",
      kwh: 51.74,
      price: 4.03,
      note: "",
      created: "2026-11-02T22:00:00.000Z",
      mode: "pct",
      p1: 20,
      p2: 80,
      cap: 77,
      loss: 12,
    },
    {
      id: "s-2",
      date: "2026-11-15",
      kind: "home",
      kwh: 12.5,
      price: 4.03,
      note: "z nabíječky; \"rychle\"",
      created: "2026-11-15T20:00:00.000Z",
      updated: "2026-11-16T08:00:00.000Z",
      mode: "kwh",
    },
    {
      id: "s-3",
      date: "2026-11-30",
      kind: "home",
      kwh: 18.4,
      price: 4.5,
      note: "přes půlnoc\ndo prosince",
      created: "2026-11-30T23:30:00.000Z",
      mode: "meter",
      start: 1250.5,
      end: 1268.9,
    },
    {
      id: "s-4",
      date: "2026-11-20",
      kind: "public",
      kwh: 38.4,
      amount: 364.8,
      note: "Ionity",
      created: "2026-11-20T12:00:00.000Z",
      updated: "2026-11-21T08:00:00.000Z",
      place: "Humpolec, Shell u D1",
      operator: "Shell",
      power: 7.4,
      duration: 2050,
      idle: null,
      pricing: null,
      estimate: false,
    },
    {
      id: "s-5",
      date: "2026-11-21",
      kind: "public",
      kwh: 20,
      amount: 0,
      note: "",
      created: "2026-11-21T12:00:00.000Z",
      place: "",
      operator: "",
      power: null,
      duration: null,
      idle: null,
      pricing: null,
      estimate: false,
    },
    {
      id: "s-6",
      date: "2026-11-22",
      kind: "public",
      kwh: 38.4,
      amount: 585.6,
      note: "",
      created: "2026-11-22T12:00:00.000Z",
      place: "",
      operator: "PRE",
      power: 150,
      duration: 2040,
      idle: 40,
      pricing: { priceList: "PRE START", band: "UFC", pricePerKwh: 14, freeMinutes: 30, feePerMinute: 2 },
      estimate: true,
    },
  ],
};

describe("serializing and loading back", () => {
  it("returns the same document, Public details, Estimates, Plans and own Price lists included (export followed by import = same data, spec cases 33, 59)", () => {
    const result = loadDocument(serializeDocument(fullDoc), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: fullDoc });
  });

  it("restores the same data from a Backup file", () => {
    const empty = loadDocument(null, testContext());
    if (!empty.ok) throw new Error("the default document always loads");

    expect(restoreBackup(empty.doc, { text: serializeDocument(fullDoc) }, testContext())).toEqual({ ok: true, doc: fullDoc });
  });

  it("stamps the time of the write into savedAt and keeps everything else", () => {
    const saved = markSaved(fullDoc, new Date("2026-12-14T18:30:00.000Z"));

    expect(saved).toEqual({ ...fullDoc, savedAt: "2026-12-14T18:30:00.000Z" });
    expect(fullDoc.savedAt).toBe("2026-12-01T07:00:00.000Z");
  });
});

describe("rejecting data the app can't read", () => {
  it("rejects invalid JSON with a message instead of falling back to the default document", () => {
    expect(loadDocument('{"format": "car-battery-pricing",', testContext())).toEqual({
      ok: false,
      reason: "invalid-json",
      message: "Data nejsou platný JSON.",
    });
  });

  it.each([
    ["another app's format", JSON.stringify({ ...fullDoc, format: "something-else" })],
    ["the original brief's settings/session/paid format", JSON.stringify({ settings: { price: 4.03, cap: 77, loss: 12 }, sessions: [], paid: {} })],
    ["JSON that isn't an object", "[1, 2, 3]"],
    ["JSON null", "null"],
  ])("rejects %s as a wrong format", (_case, raw) => {
    expect(loadDocument(raw, testContext())).toEqual({
      ok: false,
      reason: "wrong-format",
      message: "Nejde o data aplikace Nabito.",
    });
  });

  it("rejects a Backup from a newer app version (higher schemaVersion, spec case 36)", () => {
    const fromTheFuture = JSON.stringify({ ...fullDoc, schemaVersion: 5, newField: true });

    expect(loadDocument(fromTheFuture, testContext())).toEqual({
      ok: false,
      reason: "newer-version",
      message: "Záloha je z novější verze aplikace",
    });
  });

  const [pctSession, kwhSession, meterSession, publicSession, , estimate] = fullDoc.sessions;
  const { priceLists } = fullDoc.settings;
  const withSettings = (settings: object) => ({ ...fullDoc, settings: { ...fullDoc.settings, ...settings } });
  const withPublic = (fields: object) => ({ ...fullDoc, sessions: [{ ...publicSession, ...fields }] });
  const withPricing = (fields: object) => ({
    ...fullDoc,
    sessions: [{ ...estimate, pricing: { priceList: "PRE START", band: "UFC", pricePerKwh: 14, freeMinutes: 30, feePerMinute: 2, ...fields } }],
  });
  const withPriceList = (fields: object) => withSettings({ priceLists: [{ ...priceLists[0], ...fields }] });
  const withBand = (fields: object) => withPriceList({ bands: [{ ...priceLists[0]!.bands[0], ...fields }] });
  it.each([
    ["no schemaVersion", { ...fullDoc, schemaVersion: undefined }],
    ["schemaVersion 0", { ...fullDoc, schemaVersion: 0 }],
    ["a price given as text", { ...fullDoc, settings: { ...fullDoc.settings, price: "4,03" } }],
    ["no settings", { ...fullDoc, settings: undefined }],
    ["no Battery", { ...fullDoc, settings: { ...fullDoc.settings, battery: undefined } }],
    ["a Battery without losses", { ...fullDoc, settings: { ...fullDoc.settings, battery: { cap: 77 } } }],
    ["sessions that aren't a list", { ...fullDoc, sessions: {} }],
    ["a Session of an unknown kind", { ...fullDoc, sessions: [{ ...kwhSession, kind: "elsewhere" }] }],
    ["a Session without a kind", { ...fullDoc, sessions: [{ ...kwhSession, kind: undefined }] }],
    ["a Session of an unknown mode", { ...fullDoc, sessions: [{ ...kwhSession, mode: "reading" }] }],
    ["a pct Session without its snapshot", { ...fullDoc, sessions: [{ ...pctSession, cap: undefined }] }],
    ["a meter Session without its end", { ...fullDoc, sessions: [{ ...meterSession, end: null }] }],
    ["a Session with a malformed date", { ...fullDoc, sessions: [{ ...kwhSession, date: "15.11.2026" }] }],
    ["a Public Session without its amount", { ...fullDoc, sessions: [{ ...publicSession, amount: undefined }] }],
    // Spec case 35: the types of Place, Operator and Rated power are checked.
    ["a Public Session without a Place", { ...fullDoc, sessions: [{ ...publicSession, place: undefined }] }],
    ["a Public Session with a Place that isn't text", { ...fullDoc, sessions: [{ ...publicSession, place: 12 }] }],
    ["a Public Session without an Operator", { ...fullDoc, sessions: [{ ...publicSession, operator: undefined }] }],
    ["a Public Session with an Operator that isn't text", { ...fullDoc, sessions: [{ ...publicSession, operator: null }] }],
    ["a Public Session without a Rated power", { ...fullDoc, sessions: [{ ...publicSession, power: undefined }] }],
    ["a Public Session with a Rated power given as text", { ...fullDoc, sessions: [{ ...publicSession, power: "150" }] }],
    // Spec case 59: the v4 fields.
    ["a Public Session without a Duration", withPublic({ duration: undefined })],
    ["a Duration given as text", withPublic({ duration: "34:10" })],
    ["a Public Session without an Idle amount", withPublic({ idle: undefined })],
    ["an Idle amount given as text", withPublic({ idle: "40" })],
    ["a Public Session without pricing", withPublic({ pricing: undefined })],
    ["pricing that isn't an object", withPublic({ pricing: "PRE START" })],
    ["pricing without its Price list", withPricing({ priceList: undefined })],
    ["pricing without its Price band", withPricing({ band: null })],
    ["pricing without a price", withPricing({ pricePerKwh: undefined })],
    ["pricing without free minutes", withPricing({ freeMinutes: undefined })],
    ["pricing with a minute fee given as text", withPricing({ feePerMinute: "2" })],
    ["a Public Session without the Estimate mark", withPublic({ estimate: undefined })],
    ["an Estimate mark that isn't true or false", withPublic({ estimate: 0 })],
    ["an Estimate without pricing", withPublic({ estimate: true, pricing: null })],
    ["no Plans", withSettings({ plans: undefined })],
    ["Plans given as a list", withSettings({ plans: ["GOLD"] })],
    ["a Plan that isn't text", withSettings({ plans: { PRE: 1 } })],
    ["no Price lists", withSettings({ priceLists: undefined })],
    ["Price lists that aren't a list", withSettings({ priceLists: {} })],
    ["a Price list without an Operator", withPriceList({ operator: undefined })],
    ["a Price list without a Plan", withPriceList({ plan: null })],
    ["a Price list with a monthly fee given as text", withPriceList({ monthlyFee: "199" })],
    ["a Price list without its Plan's note", withPriceList({ planNote: undefined })],
    ["a Price list without a start", withPriceList({ validFrom: undefined })],
    ["a Price list with a malformed start", withPriceList({ validFrom: "1. 1. 2026" })],
    ["a Price list with a malformed end", withPriceList({ validTo: "2026-12" })],
    ["a Price list without a source", withPriceList({ source: undefined })],
    ["a Price list without Price bands", withPriceList({ bands: undefined })],
    ["a Price band without a name", withBand({ name: undefined })],
    ["a Price band of an unknown current", withBand({ current: "ac" })],
    ["a Price band without a current", withBand({ current: undefined })],
    ["a Price band with a kW limit given as text", withBand({ minKw: "22" })],
    ["a Price band without its upper kW limit", withBand({ maxKw: undefined })],
    ["a Price band without a price", withBand({ pricePerKwh: null })],
    ["a Price band without free minutes", withBand({ freeMinutes: undefined })],
    ["a Price band without a minute fee", withBand({ feePerMinute: undefined })],
    ["a night rate that isn't an object", withBand({ night: null })],
    ["a night rate without its end", withBand({ night: { from: "20:00", pricePerKwh: 7, feePerMinute: 0 } })],
    ["a night rate without a price", withBand({ night: { from: "20:00", to: "08:00", feePerMinute: 0 } })],
  ])("rejects a document with %s as damaged", (_case, damaged) => {
    expect(loadDocument(JSON.stringify(damaged), testContext())).toEqual({
      ok: false,
      reason: "invalid-data",
      message: "Data jsou poškozená.",
    });
  });

  it("loads a Home Session carrying Public Session fields without them (spec case 35)", () => {
    const stray = { ...kwhSession, place: "Doma", operator: "ČEZ", power: 11, duration: 2040, idle: 40, pricing: null, estimate: false };

    const result = loadDocument(JSON.stringify({ ...fullDoc, sessions: [stray] }), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: { ...fullDoc, sessions: [kwhSession] } });
  });

  it("loads a Rated power out of range: only its type is checked on load", () => {
    const outOfRange = { ...publicSession, power: 5000 };

    const result = loadDocument(JSON.stringify({ ...fullDoc, sessions: [outOfRange] }), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: { ...fullDoc, sessions: [outOfRange] } });
  });
});
