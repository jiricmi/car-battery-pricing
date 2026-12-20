// The Session editor's live before → after panel (docs/spec.md §5.3).
import { describe, expect, it } from "vitest";
import {
  editSessionInput,
  emptyPublicDetails,
  loadDocument,
  logSession,
  sessionEditDraft,
  sessionEditImpact,
  saveHomeCharging,
  withDraftKind,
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
  const doc = apply(saveHomeCharging(loaded.doc, { price: "10,92", cap: "77", loss: "12" }, testContext()));
  return logPct(doc, "2026-11-30");
}

function logPct(doc: Doc, date: string, p2 = "80"): Doc {
  return apply(logSession(doc, { date, note: "", inputs: { mode: "pct", p1: "20", p2 } }, testContext()));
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

describe("a free Public Session", () => {
  /** November 2026: one Public Session of 38,40 kWh for `amount` Kč. */
  function publicNovember(amount: string): Doc {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");
    const input = { date: "2026-11-30", note: "", inputs: { kind: "public" as const, kwh: "38,4", amount, details: emptyPublicDetails() } };
    return apply(logSession(loaded.doc, input, testContext()));
  }

  it("shows a cost of 0 as zdarma on the Session line", () => {
    expect(impact(publicNovember("364,8"), { amount: "0" })).toMatchObject({
      ok: true,
      session: "Nabíjení: 364,80 Kč → zdarma (38,40 kWh)",
    });
  });

  it("shows zdarma on the Session line while the edit can't be saved", () => {
    expect(impact(publicNovember("0"), { amount: "-1" })).toEqual({
      ok: false,
      session: "Nabíjení: zdarma (38,40 kWh)",
      error: "Částka nemůže být záporná.",
    });
  });
});

describe("a Session switched between Home and Public", () => {
  /** December 2026 at 4,03 Kč/kWh: Home 20 → 80 % = 51,74 kWh (208,5122 Kč), then Public 38,40 kWh for 364,80 Kč. */
  function december(): Doc {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");
    let doc = apply(saveHomeCharging(loaded.doc, { price: "4,03", cap: "77", loss: "12" }, testContext()));
    doc = logPct(doc, "2026-12-01");
    const input = { date: "2026-12-02", note: "", inputs: { kind: "public" as const, kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } };
    return apply(logSession(doc, input, testContext()));
  }

  it("names both kinds on the Session line", () => {
    const doc = december();
    const draft = withDraftKind(doc, sessionEditDraft(doc, doc.sessions[0]!.id)!, "public");

    const result = sessionEditImpact(doc, editSessionInput({ ...draft, amount: "494,95" }), testContext());

    expect(result).toMatchObject({ ok: true, session: "Nabíjení: Doma 208,51 Kč → Veřejně 494,95 Kč (51,74 kWh)" });
  });

  it("shows a free Public Session as zdarma", () => {
    const doc = december();
    const draft = withDraftKind(doc, sessionEditDraft(doc, doc.sessions[0]!.id)!, "public");

    const result = sessionEditImpact(doc, editSessionInput({ ...draft, amount: "0" }), testContext());

    expect(result).toMatchObject({ session: "Nabíjení: Doma 208,51 Kč → Veřejně zdarma (51,74 kWh)" });
  });

  it("shows both kinds' sums and the Month total on the month line", () => {
    const doc = december();
    const draft = withDraftKind(doc, sessionEditDraft(doc, doc.sessions[0]!.id)!, "public");

    const result = sessionEditImpact(doc, editSessionInput({ ...draft, amount: "494,95" }), testContext());

    expect(result).toMatchObject({
      months: [{ month: "2026-12", text: "Doma 208,51 → 0,00 Kč · Veřejně 364,80 → 859,75 Kč · Celkem 573,31 → 859,75 Kč" }],
      toast: "Uloženo · Prosinec 2026: Celkem 573,31 → 859,75 Kč",
    });
  });

  it("shows in each month only the kind whose sum changes when it also moves to another month", () => {
    const doc = december();
    const draft = withDraftKind(doc, sessionEditDraft(doc, doc.sessions[0]!.id)!, "public");

    const result = sessionEditImpact(doc, editSessionInput({ ...draft, amount: "494,95", date: "2026-11-30" }), testContext());

    expect(result).toMatchObject({
      months: [
        { month: "2026-12", text: "Doma 208,51 → 0,00 Kč · Celkem 573,31 → 364,80 Kč" },
        { month: "2026-11", text: "Veřejně 0,00 → 494,95 Kč · Celkem 0,00 → 494,95 Kč" },
      ],
      toast: "Uloženo · Prosinec 2026: Celkem 573,31 → 364,80 Kč, Listopad 2026: Celkem 0,00 → 494,95 Kč",
    });
  });
});

describe("the month line", () => {
  it("shows the changed Home sum, then the Month total, with 2 decimals", () => {
    const result = impact(november(), { mode: "kwh", kwh: "54,95" }); // 600,054 Kč

    expect(result).toEqual({
      ok: true,
      session: "Nabíjení: 565,00 → 600,05 Kč (54,95 kWh)",
      months: [{ month: "2026-11", text: "Doma 565,00 → 600,05 Kč · Celkem 565,00 → 600,05 Kč" }],
      toast: "Uloženo · Listopad 2026: Celkem 565,00 → 600,05 Kč",
    });
  });

  it("leaves out a kind whose sum changes only below 2 decimals", () => {
    // 565,0008 Kč → 56,50 kWh × 10,00 Kč/kWh = 565,00 Kč
    expect(impact(november(), { mode: "kwh", kwh: "56,5", price: "10" })).toMatchObject({
      months: [{ text: "Celkem 565,00 → 565,00 Kč" }],
    });
  });

  it("shows only the unchanged Month total when only the note changes", () => {
    expect(impact(november(), { note: "jen poznámka" })).toMatchObject({
      months: [{ text: "Celkem 565,00 → 565,00 Kč" }],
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
        { month: "2026-11", text: "Doma 565,00 → 0,00 Kč · Celkem 565,00 → 0,00 Kč" },
        { month: "2026-12", text: "Doma 94,13 → 659,13 Kč · Celkem 94,13 → 659,13 Kč" },
      ],
      toast: "Uloženo · Listopad 2026: Celkem 565,00 → 0,00 Kč, Prosinec 2026: Celkem 94,13 → 659,13 Kč",
    });
  });

  it("starts an empty month at 0,00", () => {
    expect(impact(november(), { date: "2026-10-31" })).toMatchObject({
      months: [
        { month: "2026-11", text: "Doma 565,00 → 0,00 Kč · Celkem 565,00 → 0,00 Kč" },
        { month: "2026-10", text: "Doma 0,00 → 565,00 Kč · Celkem 0,00 → 565,00 Kč" },
      ],
    });
  });
});
