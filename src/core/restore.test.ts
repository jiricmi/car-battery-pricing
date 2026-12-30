import { describe, expect, it } from "vitest";
import {
  backupSummary,
  emptyPublicDetails,
  isFirstRun,
  restoreBackup,
  startEmpty,
  loadDocument,
  logSession,
  serializeDocument,
  saveHomeCharging,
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

/** Saves Nastavení: the price and the Battery. */
function setHome(doc: Doc, price = "4,03", cap = "77", loss = "12"): Doc {
  return apply(saveHomeCharging(doc, { price, cap, loss }, testContext()));
}

/** The default document with the price set and a kWh Session on each given date. */
function docWithSessions(dates: string[], ctx = testContext()): Doc {
  let doc = setHome(defaultDoc(ctx));
  for (const date of dates) {
    doc = apply(logSession(doc, { date, note: "", inputs: { mode: "kwh", kwh: "10" } }, ctx));
  }
  return doc;
}

describe("import preview (spec case 21)", () => {
  it("counts the Sessions and gives their date range", () => {
    // Logged out of date order: the range comes from the dates, not the order.
    const backup = docWithSessions(["2026-11-15", "2026-10-03", "2026-11-28"]);

    expect(backupSummary(backup)).toEqual({ sessions: 3, home: 3, public: 0, from: "2026-10-03", to: "2026-11-28" });
  });

  it("splits the count into Home and Public", () => {
    const ctx = testContext();
    let backup = docWithSessions(["2026-11-15", "2026-11-16"], ctx);
    backup = apply(logSession(backup, { date: "2026-11-20", note: "", inputs: { kind: "public", kwh: "20", amount: "0", details: emptyPublicDetails() } }, ctx));

    expect(backupSummary(backup)).toMatchObject({ sessions: 3, home: 2, public: 1 });
  });

  it("has no date range when the Backup holds no Sessions", () => {
    expect(backupSummary(defaultDoc())).toEqual({ sessions: 0, home: 0, public: 0, from: null, to: null });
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
    const current = setHome(docWithSessions(["2026-11-02"], testContext("current")), "4,03", "52", "10");
    const backup = defaultDoc(testContext("backup"));

    const restored = apply(restoreBackup(current, { text: serializeDocument(backup) }, testContext()));

    expect(restored.sessions).toEqual([]);
    expect(restored.settings).toEqual({ price: null, battery: { cap: 77, loss: 12 }, plans: {}, priceLists: [] });
  });

  it.each([
    ["invalid JSON", "{", "Data nejsou platný JSON."],
    ["a wrong format", JSON.stringify({ format: "other" }), "Nejde o data aplikace Nabito."],
    [
      "the original brief's settings/session/paid format",
      JSON.stringify({ settings: { price: 4.03, cap: 77, loss: 12 }, sessions: [], paid: { "2026-11": true } }),
      "Nejde o data aplikace Nabito.",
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
  it("is a first run with the default data", () => {
    expect(isFirstRun(defaultDoc())).toBe(true);
  });

  it("is a first run after restoring a Backup without Sessions", () => {
    const restored = apply(restoreBackup(defaultDoc(), { text: serializeDocument(defaultDoc()) }, testContext()));

    expect(isFirstRun(restored)).toBe(true);
  });

  it.each([
    ["the price is set", (doc: Doc) => setHome(doc)],
    ["the Battery is changed", (doc: Doc) => setHome(doc, "4,03", "58", "10")],
  ])("is still a first run once %s, as long as nothing is logged", (_case, change) => {
    expect(isFirstRun(change(defaultDoc()))).toBe(true);
  });

  it("is not a first run once a Session is logged", () => {
    expect(isFirstRun(docWithSessions(["2026-11-02"]))).toBe(false);
  });
});
