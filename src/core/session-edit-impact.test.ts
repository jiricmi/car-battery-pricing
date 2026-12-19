// The Session editor's live before → after panel (docs/spec.md §5.3).
import { describe, expect, it } from "vitest";
import {
  editSessionInput,
  loadDocument,
  logSession,
  serializeDocument,
  sessionEditDraft,
  sessionEditImpact,
  setPrice,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SessionEditDraft,
} from "./index.ts";

/** Evening of 14 Dec 2026 in local time, so "today" is 2026-12-14 in any time zone. */
function testContext(now = new Date(2026, 11, 14, 21, 15)): CommandContext {
  return { now, newId: () => `id-${++idCounter}` };
}
let idCounter = 0;

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

/**
 * November 2026: one Session of 20 → 80 % (51,74 kWh) at 10,92 Kč/kWh
 * = 565,0008 Kč. The edited Session is always this one.
 */
function november(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  const doc = apply(setPrice(loaded.doc, { price: "10,92" }, testContext()));
  return logPct(doc, "2026-11-30");
}

function logPct(doc: Doc, date: string, p2 = "80"): Doc {
  return apply(logSession(doc, { date, carId: doc.cars[0]!.id, note: "", inputs: { mode: "pct", p1: "20", p2 } }, testContext()));
}

/** `doc` as if loaded from a v1 document that also holds `payments`. */
function withPayments(doc: Doc, payments: unknown[]): Doc {
  const loaded = loadDocument(JSON.stringify({ ...JSON.parse(serializeDocument(doc)), payments }), testContext());
  if (!loaded.ok) throw new Error(`document rejected: ${loaded.message}`);
  return loaded.doc;
}

function impact(doc: Doc, change: Partial<SessionEditDraft>) {
  const draft = { ...sessionEditDraft(doc, doc.sessions[0]!.id)!, ...change };
  return sessionEditImpact(doc, editSessionInput(draft), testContext());
}

describe("the Session line", () => {
  it("shows the cost before → after and the new kWh", () => {
    expect(impact(november(), { p2: "90" })).toMatchObject({
      ok: true,
      session: "Nabíjení: 565,00 → 659,24 Kč (60,37 kWh)",
    });
  });

  it("shows the cost and kWh before and why the edit can't be saved while it is invalid", () => {
    expect(impact(november(), { p2: "10" })).toEqual({
      ok: false,
      session: "Nabíjení: 565,00 Kč (51,74 kWh)",
      error: "Konečná procenta musí být větší než počáteční.",
    });
  });
});

describe("the month line", () => {
  it("shows only the Month total change, with 2 decimals", () => {
    const result = impact(november(), { mode: "kwh", kwh: "54,95" }); // 600,054 Kč

    expect(result).toEqual({
      ok: true,
      session: "Nabíjení: 565,00 → 600,05 Kč (54,95 kWh)",
      months: [{ month: "2026-11", text: "Celkem 565,00 → 600,05 Kč" }],
      toast: "Uloženo · Celkem 565,00 → 600,05 Kč",
    });
  });

  it("shows an unchanged Month total when only the note changes", () => {
    expect(impact(november(), { note: "jen poznámka" })).toMatchObject({
      months: [{ text: "Celkem 565,00 → 565,00 Kč" }],
    });
  });

  it("ignores stored Payments", () => {
    const doc = withPayments(november(), [{ month: "2026-11", date: "2026-12-01", amount: 565 }]);

    expect(impact(doc, { p2: "70" })).toEqual({
      ok: true,
      session: "Nabíjení: 565,00 → 470,87 Kč (43,12 kWh)",
      months: [{ month: "2026-11", text: "Celkem 565,00 → 470,87 Kč" }],
      toast: "Uloženo · Celkem 565,00 → 470,87 Kč",
    });
  });
});

describe("a Session moving to another month", () => {
  it("shows both months: the one it leaves, then the one it joins", () => {
    const doc = logPct(november(), "2026-12-02", "30"); // 8,62 kWh × 10,92 = 94,1304 Kč

    const result = impact(doc, { date: "2026-12-05" });

    expect(result).toEqual({
      ok: true,
      session: "Nabíjení: 565,00 → 565,00 Kč (51,74 kWh)",
      months: [
        { month: "2026-11", text: "Celkem 565,00 → 0,00 Kč" },
        { month: "2026-12", text: "Celkem 94,13 → 659,13 Kč" },
      ],
      toast: "Uloženo · listopad 2026: Celkem 565,00 → 0,00 Kč, prosinec 2026: Celkem 94,13 → 659,13 Kč",
    });
  });

  it("starts an empty month at 0,00", () => {
    expect(impact(november(), { date: "2026-10-31" })).toMatchObject({
      months: [
        { month: "2026-11", text: "Celkem 565,00 → 0,00 Kč" },
        { month: "2026-10", text: "Celkem 0,00 → 565,00 Kč" },
      ],
    });
  });
});
