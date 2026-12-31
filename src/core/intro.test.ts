import { describe, expect, it } from "vitest";
import { loadDocument, playsIntro, type Doc } from "./index.ts";

const ctx = { now: new Date(2026, 11, 31, 7, 30), newId: () => "id" };

function docWith(sessions: object[]): Doc {
  const loaded = loadDocument(
    JSON.stringify({
      format: "car-battery-pricing",
      schemaVersion: 4,
      savedAt: "2026-12-30T18:00:00.000Z",
      settings: { price: 4.03, battery: { cap: 77, loss: 12 }, plans: {}, priceLists: [] },
      sessions,
    }),
    ctx,
  );
  if (!loaded.ok) throw new Error(loaded.message);
  return loaded.doc;
}

const doc = docWith([
  { id: "s1", kind: "home", mode: "kwh", date: "2026-12-28", kwh: 10, price: 4.03, note: "", created: "2026-12-28T18:00:00.000Z" },
]);

type Start = Parameters<typeof playsIntro>[0];

/** The first start on 31 Dec 2026; it last played the day before. */
function start(overrides: Partial<Start> = {}): Start {
  return { now: ctx.now, lastPlayed: { ok: true, day: "2026-12-30" }, doc, onHome: true, animations: true, ...overrides };
}

describe("Whether the charging intro plays", () => {
  it("plays on the first start of the day", () => {
    expect(playsIntro(start())).toBe(true);
  });

  it("doesn't play on a second start that day", () => {
    expect(playsIntro(start({ lastPlayed: { ok: true, day: "2026-12-31" } }))).toBe(false);
  });

  it("plays again the next day, right after midnight local time", () => {
    expect(playsIntro(start({ now: new Date(2027, 0, 1, 0, 5), lastPlayed: { ok: true, day: "2026-12-31" } }))).toBe(true);
  });

  it("plays when it never has", () => {
    expect(playsIntro(start({ lastPlayed: { ok: true, day: null } }))).toBe(true);
  });

  it("doesn't play on the first run", () => {
    expect(playsIntro(start({ lastPlayed: { ok: true, day: null }, doc: docWith([]) }))).toBe(false);
  });

  it("doesn't play over unreadable data", () => {
    expect(playsIntro(start({ doc: null }))).toBe(false);
  });

  it("doesn't play with animations off", () => {
    expect(playsIntro(start({ animations: false }))).toBe(false);
  });

  it("doesn't play when the app starts elsewhere than on Zápis / Home", () => {
    expect(playsIntro(start({ onHome: false }))).toBe(false);
  });

  it("doesn't play when the stored day couldn't be read", () => {
    expect(playsIntro(start({ lastPlayed: { ok: false } }))).toBe(false);
  });

  it("doesn't play when the stored day isn't a date", () => {
    expect(playsIntro(start({ lastPlayed: { ok: true, day: "včera" } }))).toBe(false);
  });
});
