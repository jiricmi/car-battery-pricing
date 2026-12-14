import { describe, expect, it } from "vitest";
import {
  backupSummary,
  isFirstRun,
  restoreBackup,
  startEmpty,
  loadDocument,
  logSession,
  serializeDocument,
  setPrice,
  type CommandContext,
  type CommandResult,
  type Doc,
} from "./index.ts";

/** Evening of 30 Nov 2026 in local time. */
function testContext(prefix = "id"): CommandContext {
  let counter = 0;
  return { now: new Date(2026, 10, 30, 21, 15), newId: () => `${prefix}-${++counter}` };
}

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function defaultDoc(ctx = testContext()): Doc {
  const loaded = loadDocument(null, ctx);
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

/** The default document with the price set and a kWh Session on each given date. */
function docWithSessions(dates: string[], ctx = testContext()): Doc {
  let doc = apply(setPrice(defaultDoc(ctx), { price: "4,03" }, ctx));
  for (const date of dates) {
    const carId = doc.cars[0]!.id;
    doc = apply(logSession(doc, { date, carId, note: "", inputs: { mode: "kwh", kwh: "10" } }, ctx));
  }
  return doc;
}

describe("import preview", () => {
  it("counts Cars, Sessions and Payments and gives the Sessions' date range", () => {
    // Logged out of date order: the range comes from the dates, not the order.
    const doc = docWithSessions(["2026-11-15", "2026-10-03", "2026-11-28"]);
    const backup: Doc = {
      ...doc,
      cars: [...doc.cars, { id: "car-2", name: "Zoe", cap: 52, loss: 10 }],
      payments: [{ month: "2026-10", date: "2026-11-01", amount: 41 }],
    };

    expect(backupSummary(backup)).toEqual({
      cars: 2,
      sessions: 3,
      payments: 1,
      from: "2026-10-03",
      to: "2026-11-28",
    });
  });

  it("has no date range when the Backup holds no Sessions", () => {
    expect(backupSummary(defaultDoc())).toEqual({ cars: 1, sessions: 0, payments: 0, from: null, to: null });
  });
});

describe("restoring from a Backup", () => {
  it("replaces the whole document with the Backup and never merges", () => {
    const current = docWithSessions(["2026-11-02", "2026-11-20"], testContext("current"));
    const backup = docWithSessions(["2026-09-10"], testContext("backup"));

    const result = restoreBackup(current, { text: serializeDocument(backup) }, testContext());

    expect(result).toEqual({ ok: true, doc: backup });
  });

  it("restores a Backup with fewer records than the current data without keeping any of them", () => {
    const current = {
      ...docWithSessions(["2026-11-02"], testContext("current")),
      payments: [{ month: "2026-11", date: "2026-11-30", amount: 41 }],
    };
    const backup = defaultDoc(testContext("backup"));

    const restored = apply(restoreBackup(current, { text: serializeDocument(backup) }, testContext()));

    expect(restored.sessions).toEqual([]);
    expect(restored.payments).toEqual([]);
    expect(restored.settings.price).toBeNull();
    expect(restored.cars.map((car) => car.id)).toEqual(["backup-1"]);
  });

  it.each([
    ["invalid JSON", "{", "Data nejsou platný JSON."],
    ["a wrong format", JSON.stringify({ format: "other" }), "Nejde o data aplikace Nabíjení."],
    [
      "the original brief's settings/session/paid format",
      JSON.stringify({ settings: { price: 4.03, cap: 77, loss: 12 }, sessions: [], paid: { "2026-11": true } }),
      "Nejde o data aplikace Nabíjení.",
    ],
    [
      "a newer schemaVersion",
      JSON.stringify({ ...defaultDoc(), schemaVersion: 99 }),
      "Záloha je z novější verze aplikace",
    ],
  ])("rejects %s with a message", (_case, text, error) => {
    const current = docWithSessions(["2026-11-02"]);

    expect(restoreBackup(current, { text }, testContext())).toEqual({ ok: false, error });
  });
});

describe("starting empty after unreadable stored data", () => {
  it("replaces everything with the default document", () => {
    const current = docWithSessions(["2026-11-02"], testContext("current"));

    const result = startEmpty(current, undefined, testContext("fresh"));

    expect(result).toEqual({ ok: true, doc: defaultDoc(testContext("fresh")) });
  });
});

describe("first run (offering to restore on Zápis)", () => {
  it("is a first run with the untouched default data", () => {
    expect(isFirstRun(defaultDoc())).toBe(true);
  });

  it("is a first run after restoring a Backup of untouched default data", () => {
    const restored = apply(restoreBackup(defaultDoc(), { text: serializeDocument(defaultDoc()) }, testContext()));

    expect(isFirstRun(restored)).toBe(true);
  });

  it.each([
    ["a Session is logged", () => docWithSessions(["2026-11-02"])],
    ["the price is set", (doc: Doc) => apply(setPrice(doc, { price: "4,03" }, testContext()))],
    ["the default Car is renamed", (doc: Doc) => ({ ...doc, cars: [{ ...doc.cars[0]!, name: "Octavia" }] })],
    ["the default Car's capacity is changed", (doc: Doc) => ({ ...doc, cars: [{ ...doc.cars[0]!, cap: 58 }] })],
    ["the default Car's losses are changed", (doc: Doc) => ({ ...doc, cars: [{ ...doc.cars[0]!, loss: 10 }] })],
    ["a Car is added", (doc: Doc) => ({ ...doc, cars: [...doc.cars, { id: "car-2", name: "Zoe", cap: 52, loss: 10 }] })],
    ["a Payment exists", (doc: Doc) => ({ ...doc, payments: [{ month: "2026-11", date: "2026-11-30", amount: 0 }] })],
  ])("is not a first run once %s", (_case, change) => {
    expect(isFirstRun(change(defaultDoc()))).toBe(false);
  });
});
