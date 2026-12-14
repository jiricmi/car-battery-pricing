// The Session editor's live before → after panel (docs/spec.md §5.3).
import { describe, expect, it } from "vitest";
import {
  editSessionInput,
  loadDocument,
  logSession,
  markPaid,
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
 * = 565,0008 → 565 Kč. The edited Session is always this one.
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

function paid(doc: Doc, month = "2026-11"): Doc {
  return apply(markPaid(doc, { month, date: "2026-12-01" }, testContext()));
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
  it("shows only the Month total change without a Payment", () => {
    const result = impact(november(), { mode: "kwh", kwh: "54,95" }); // 600,054 → 600 Kč

    expect(result).toMatchObject({
      ok: true,
      months: [{ month: "2026-11", before: 565, after: 600, paid: null, text: "K úhradě: 565 → 600 Kč" }],
      toast: "Uloženo · K úhradě 565 → 600 Kč",
    });
  });

  it("shows what is left to pay against the Payment when the month grows", () => {
    const result = impact(paid(november()), { mode: "kwh", kwh: "54,95" });

    expect(result).toMatchObject({
      ok: true,
      months: [
        {
          month: "2026-11",
          before: 565,
          after: 600,
          paid: 565,
          status: { kind: "underpaid", amount: 35 },
          text: "K úhradě: 565 → 600 Kč · zaplaceno 565 → doplatit 35 Kč",
        },
      ],
      toast: "Uloženo · K úhradě 565 → 600 Kč",
    });
  });

  it("shows the overpayment when the month shrinks", () => {
    const result = impact(paid(november()), { p2: "70" }); // 470,87 → 471 Kč

    expect(result).toMatchObject({
      months: [{ text: "K úhradě: 565 → 471 Kč · zaplaceno 565 → přeplaceno 94 Kč" }],
    });
  });

  it("says when the Month total still matches the Payment", () => {
    const result = impact(paid(november()), { note: "jen poznámka" });

    expect(result).toMatchObject({
      months: [{ before: 565, after: 565, text: "K úhradě: 565 → 565 Kč · zaplaceno 565 → beze změny proti platbě" }],
    });
  });
});

describe("a Session moving to another month", () => {
  it("shows both months: the one it leaves, then the one it joins", () => {
    let doc = paid(november());
    doc = logPct(doc, "2026-12-02", "30"); // 8,62 kWh × 10,92 = 94,13 → 94 Kč

    const result = impact(doc, { date: "2026-12-05" });

    expect(result).toMatchObject({
      ok: true,
      session: "Nabíjení: 565,00 → 565,00 Kč (51,74 kWh)",
      months: [
        {
          month: "2026-11",
          before: 565,
          after: 0,
          paid: 565,
          text: "K úhradě: 565 → 0 Kč · zaplaceno 565 → přeplaceno 565 Kč",
        },
        { month: "2026-12", before: 94, after: 659, paid: null, text: "K úhradě: 94 → 659 Kč" },
      ],
      toast: "Uloženo · K úhradě listopad 2026: 565 → 0 Kč, prosinec 2026: 94 → 659 Kč",
    });
  });

  it("starts an empty month at 0", () => {
    const result = impact(november(), { date: "2026-10-31" });

    expect(result).toMatchObject({
      months: [
        { month: "2026-11", before: 565, after: 0, text: "K úhradě: 565 → 0 Kč" },
        { month: "2026-10", before: 0, after: 565, text: "K úhradě: 0 → 565 Kč" },
      ],
    });
  });
});
