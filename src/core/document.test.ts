import { describe, expect, it } from "vitest";
import { loadDocument, markSaved, serializeDocument, type CommandContext, type Doc } from "./index.ts";

/** A fixed clock and a predictable ID generator, as the app would inject. */
function testContext(now = "2026-11-30T21:15:00.000Z"): CommandContext {
  let counter = 0;
  return { now: new Date(now), newId: () => `id-${++counter}` };
}

describe("loading the document from storage", () => {
  it("empty storage yields the v3 default document: Battery 77 kWh, 12 %, no price, no Sessions (spec cases 17, 33)", () => {
    const result = loadDocument(null, testContext());

    expect(result).toEqual({
      ok: true,
      empty: true,
      doc: {
        format: "car-battery-pricing",
        schemaVersion: 3,
        savedAt: "2026-11-30T21:15:00.000Z",
        settings: { price: null, battery: { cap: 77, loss: 12 } },
        sessions: [],
      },
    });
  });
});

/** A document using every kind of record, as a Backup from real use would. */
const fullDoc: Doc = {
  format: "car-battery-pricing",
  schemaVersion: 3,
  savedAt: "2026-12-01T07:00:00.000Z",
  settings: { price: 4.03, battery: { cap: 52, loss: 10.5 } },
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
    },
  ],
};

describe("serializing and loading back", () => {
  it("returns the same document, Place / Operator / Rated power included (export followed by import = same data, spec case 33)", () => {
    const result = loadDocument(serializeDocument(fullDoc), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: fullDoc });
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
    const fromTheFuture = JSON.stringify({ ...fullDoc, schemaVersion: 4, newField: true });

    expect(loadDocument(fromTheFuture, testContext())).toEqual({
      ok: false,
      reason: "newer-version",
      message: "Záloha je z novější verze aplikace",
    });
  });

  const [pctSession, kwhSession, meterSession, publicSession] = fullDoc.sessions;
  it.each([
    ["no schemaVersion", { ...fullDoc, schemaVersion: undefined }],
    ["schemaVersion 0", { ...fullDoc, schemaVersion: 0 }],
    ["a price given as text", { ...fullDoc, settings: { ...fullDoc.settings, price: "4,03" } }],
    ["no settings", { ...fullDoc, settings: undefined }],
    ["no Battery", { ...fullDoc, settings: { price: 4.03 } }],
    ["a Battery without losses", { ...fullDoc, settings: { price: 4.03, battery: { cap: 77 } } }],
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
  ])("rejects a document with %s as damaged", (_case, damaged) => {
    expect(loadDocument(JSON.stringify(damaged), testContext())).toEqual({
      ok: false,
      reason: "invalid-data",
      message: "Data jsou poškozená.",
    });
  });

  it("loads a Home Session carrying Place / Operator / Rated power without them (spec case 35)", () => {
    const stray = { ...kwhSession, place: "Doma", operator: "ČEZ", power: 11 };

    const result = loadDocument(JSON.stringify({ ...fullDoc, sessions: [stray] }), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: { ...fullDoc, sessions: [kwhSession] } });
  });

  it("loads a Rated power out of range: only its type is checked on load", () => {
    const outOfRange = { ...publicSession, power: 5000 };

    const result = loadDocument(JSON.stringify({ ...fullDoc, sessions: [outOfRange] }), testContext());

    expect(result).toEqual({ ok: true, empty: false, doc: { ...fullDoc, sessions: [outOfRange] } });
  });
});
