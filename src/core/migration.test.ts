import { describe, expect, it } from "vitest";
import { loadDocument, restoreBackup, type CommandContext, type Doc } from "./index.ts";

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

describe("migrating a v1 document to v2 (spec case 20)", () => {
  it("turns every Session into a Home Session without carId, values unchanged; drops Cars and Payments", () => {
    expect(loaded(v1)).toEqual({
      format: "car-battery-pricing",
      schemaVersion: 2,
      savedAt: "2026-12-01T07:00:00.000Z",
      settings: { price: 4.03, battery: { cap: 52, loss: 10.5 } },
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

    expect(doc.settings).toEqual({ price: 4.03, battery: { cap: 52, loss: 10.5 } });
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
