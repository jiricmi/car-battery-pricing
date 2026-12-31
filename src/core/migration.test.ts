import { describe, expect, it } from "vitest";
import { loadDocument, monthSums, restoreBackup, type CommandContext, type Doc } from "./index.ts";

function testContext(): CommandContext {
  let counter = 0;
  return { now: new Date("2026-12-19T10:00:00.000Z"), newId: () => `id-${++counter}` };
}

/** A v1 document as stored by the v1 app: two Cars, Sessions of both, a Payment. */
const v1 = {
  format: "car-battery-pricing",
  schemaVersion: 1,
  savedAt: "2026-12-01T07:00:00.000Z",
  settings: { price: 4.03 },
  cars: [
    { id: "car-1", name: "Moje auto", cap: 77, loss: 12 },
    { id: "car-2", name: "Zoe", cap: 52, loss: 10.5 },
  ],
  sessions: [
    {
      id: "s-1",
      date: "2026-11-20",
      carId: "car-1",
      kwh: 51.74,
      price: 4.03,
      note: "",
      created: "2026-11-20T22:00:00.000Z",
      mode: "pct",
      p1: 20,
      p2: 80,
      cap: 77,
      loss: 12,
    },
    // Logged last, though dated earlier and listed in the middle.
    {
      id: "s-2",
      date: "2026-11-02",
      carId: "car-2",
      kwh: 12.5,
      price: 4.5,
      note: "z nabíječky",
      created: "2026-11-25T20:00:00.000Z",
      updated: "2026-11-26T08:00:00.000Z",
      mode: "kwh",
    },
    {
      id: "s-3",
      date: "2026-11-30",
      carId: "car-1",
      kwh: 18.4,
      price: 4.03,
      note: "",
      created: "2026-11-24T23:30:00.000Z",
      mode: "meter",
      start: 1250.5,
      end: 1268.9,
    },
  ],
  payments: [{ month: "2026-10", date: "2026-11-01", amount: 340 }],
};

function loaded(raw: unknown): Doc {
  const result = loadDocument(JSON.stringify(raw), testContext());
  if (!result.ok) throw new Error(`rejected: ${result.message}`);
  return result.doc;
}

describe("migrating a v1 document to v4 (spec cases 20, 34, 59)", () => {
  it("turns every Session into a Home Session without carId, values unchanged; drops Cars and Payments (whole chain)", () => {
    expect(loaded(v1)).toEqual({
      format: "car-battery-pricing",
      schemaVersion: 4,
      savedAt: "2026-12-01T07:00:00.000Z",
      settings: { price: 4.03, battery: { cap: 52, loss: 10.5 }, plans: {}, priceLists: [] },
      sessions: [
        {
          id: "s-1",
          date: "2026-11-20",
          kind: "home",
          kwh: 51.74,
          price: 4.03,
          note: "",
          created: "2026-11-20T22:00:00.000Z",
          mode: "pct",
          p1: 20,
          p2: 80,
          cap: 77,
          loss: 12,
        },
        {
          id: "s-2",
          date: "2026-11-02",
          kind: "home",
          kwh: 12.5,
          price: 4.5,
          note: "z nabíječky",
          created: "2026-11-25T20:00:00.000Z",
          updated: "2026-11-26T08:00:00.000Z",
          mode: "kwh",
        },
        {
          id: "s-3",
          date: "2026-11-30",
          kind: "home",
          kwh: 18.4,
          price: 4.03,
          note: "",
          created: "2026-11-24T23:30:00.000Z",
          mode: "meter",
          start: 1250.5,
          end: 1268.9,
        },
      ],
    });
  });

  it("takes the Battery from the Car of the most recently created Session", () => {
    const lastIsMine = {
      ...v1,
      sessions: v1.sessions.map((s) => (s.id === "s-1" ? { ...s, created: "2026-12-01T06:00:00.000Z" } : s)),
    };

    expect(loaded(lastIsMine).settings.battery).toEqual({ cap: 77, loss: 12 });
  });

  it("takes the Battery from the first Car when nothing was logged", () => {
    const doc = loaded({ ...v1, cars: [...v1.cars].reverse(), sessions: [], payments: [] });

    expect(doc.settings).toEqual({ price: 4.03, battery: { cap: 52, loss: 10.5 }, plans: {}, priceLists: [] });
    expect(doc.sessions).toEqual([]);
  });

  it("keeps a price that was never set", () => {
    expect(loaded({ ...v1, settings: { price: null } }).settings.price).toBeNull();
  });

  it.each([
    ["no cars list", { ...v1, cars: undefined }],
    ["no Car at all", { ...v1, cars: [] }],
    ["a Car without a capacity", { ...v1, cars: [{ id: "car-1", name: "Moje auto", loss: 12 }], sessions: [] }],
    ["sessions that aren't a list", { ...v1, sessions: {} }],
    ["a Session of an unknown mode", { ...v1, sessions: [{ ...v1.sessions[1], mode: "reading" }] }],
    ["no settings", { ...v1, settings: undefined }],
  ])("rejects a v1 document with %s as damaged", (_case, damaged) => {
    expect(loadDocument(JSON.stringify(damaged), testContext())).toEqual({
      ok: false,
      reason: "invalid-data",
      message: "Data jsou poškozená.",
    });
  });

  it("restores a v1 Backup file, migrated", () => {
    const result = restoreBackup(loaded({ ...v1, sessions: [] }), { text: JSON.stringify(v1) }, testContext());

    expect(result).toEqual({ ok: true, doc: loaded(v1) });
  });
});

/** A v2 document as stored by the v2 app: Home Sessions and Public Sessions. */
const v2 = {
  format: "car-battery-pricing",
  schemaVersion: 2,
  savedAt: "2026-12-01T07:00:00.000Z",
  settings: { price: 4.03, battery: { cap: 77, loss: 12 } },
  sessions: [
    {
      id: "s-1",
      date: "2026-11-20",
      kind: "home",
      kwh: 51.74,
      price: 4.03,
      note: "",
      created: "2026-11-20T22:00:00.000Z",
      mode: "pct",
      p1: 20,
      p2: 80,
      cap: 77,
      loss: 12,
    },
    {
      id: "s-2",
      date: "2026-11-21",
      kind: "public",
      kwh: 38.4,
      amount: 364.8,
      note: "Ionity",
      created: "2026-11-21T12:00:00.000Z",
      updated: "2026-11-22T08:00:00.000Z",
    },
    {
      id: "s-3",
      date: "2026-11-22",
      kind: "home",
      kwh: 12.5,
      price: 4.5,
      note: "",
      created: "2026-11-22T20:00:00.000Z",
      mode: "kwh",
    },
    {
      id: "s-4",
      date: "2026-11-23",
      kind: "public",
      kwh: 20,
      amount: 0,
      note: "",
      created: "2026-11-23T12:00:00.000Z",
    },
  ],
};

describe("migrating a v2 document to v4 (spec cases 34, 59)", () => {
  it("gives every Public Session empty details and no Estimate; Home Sessions untouched (whole chain)", () => {
    const [pctHome, publicSession, kwhHome, freePublic] = v2.sessions;

    expect(loaded(v2)).toEqual({
      ...v2,
      schemaVersion: 4,
      settings: { ...v2.settings, plans: {}, priceLists: [] },
      sessions: [
        pctHome,
        { ...publicSession, place: "", operator: "", power: null, duration: null, idle: null, pricing: null, estimate: false },
        kwhHome,
        { ...freePublic, place: "", operator: "", power: null, duration: null, idle: null, pricing: null, estimate: false },
      ],
    });
  });

  it.each([
    ["sessions that aren't a list", { ...v2, sessions: {} }],
    ["a Session that isn't an object", { ...v2, sessions: ["s-1"] }],
    ["a Public Session without its amount", { ...v2, sessions: [{ ...v2.sessions[1], amount: undefined }] }],
    ["no settings", { ...v2, settings: undefined }],
  ])("rejects a v2 document with %s as damaged", (_case, damaged) => {
    expect(loadDocument(JSON.stringify(damaged), testContext())).toEqual({
      ok: false,
      reason: "invalid-data",
      message: "Data jsou poškozená.",
    });
  });

  it("restores a v2 Backup file, migrated", () => {
    const result = restoreBackup(loaded({ ...v2, sessions: [] }), { text: JSON.stringify(v2) }, testContext());

    expect(result).toEqual({ ok: true, doc: loaded(v2) });
  });
});

/** A v3 document as stored by the v3 app: Public Sessions with their details. */
const v3 = {
  ...v2,
  schemaVersion: 3,
  sessions: [
    v2.sessions[0],
    { ...v2.sessions[1], place: "Humpolec, Shell u D1", operator: "PRE", power: 150 },
    v2.sessions[2],
    { ...v2.sessions[3], place: "", operator: "", power: null },
  ],
};

describe("migrating a v3 document to v4 (spec case 59)", () => {
  it("adds the empty new fields to Public Sessions and Settings, everything else unchanged", () => {
    const [pctHome, publicSession, kwhHome, freePublic] = v3.sessions;
    const added = { duration: null, idle: null, pricing: null, estimate: false };

    expect(loaded(v3)).toEqual({
      ...v3,
      schemaVersion: 4,
      settings: { price: 4.03, battery: { cap: 77, loss: 12 }, plans: {}, priceLists: [] },
      sessions: [pctHome, { ...publicSession, ...added }, kwhHome, { ...freePublic, ...added }],
    });
  });

  it("keeps the month sums", () => {
    const sums = monthSums(loaded(v3), "2026-11");

    // Home 51.74 × 4.03 + 12.5 × 4.5, Public 364.8 + 0.
    expect(sums.home.cost).toBeCloseTo(264.7622, 10);
    expect(sums.public).toEqual({ kwh: 58.4, cost: 364.8 });
    expect(sums.total).toBeCloseTo(629.5622, 10);
  });

  it.each([
    ["sessions that aren't a list", { ...v3, sessions: {} }],
    ["a Session that isn't an object", { ...v3, sessions: ["s-1"] }],
    ["a Public Session without an Operator", { ...v3, sessions: [{ ...v3.sessions[1], operator: undefined }] }],
    ["no settings", { ...v3, settings: undefined }],
  ])("rejects a v3 document with %s as damaged", (_case, damaged) => {
    expect(loadDocument(JSON.stringify(damaged), testContext())).toEqual({
      ok: false,
      reason: "invalid-data",
      message: "Data jsou poškozená.",
    });
  });

  it("restores a v3 Backup file, migrated", () => {
    const result = restoreBackup(loaded({ ...v3, sessions: [] }), { text: JSON.stringify(v3) }, testContext());

    expect(result).toEqual({ ok: true, doc: loaded(v3) });
  });
});
