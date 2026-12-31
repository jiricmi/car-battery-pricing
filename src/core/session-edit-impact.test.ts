// What an edit does to the Session's cost and its months, as the Session editor shows it (docs/spec.md §5.3).
import { describe, expect, it } from "vitest";
import {
  editedToast,
  editSessionInput,
  emptyPublicDetails,
  formatCostChange,
  loadDocument,
  logSession,
  previousCostText,
  round2,
  sessionEditDraft,
  sessionEditImpact,
  saveHomeCharging,
  withDraftKind,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SessionEditDraft,
  type SessionEditImpact,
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

function impact(doc: Doc, change: Partial<SessionEditDraft>): SessionEditImpact {
  const draft = { ...sessionEditDraft(doc, doc.sessions[0]!.id)!, ...change };
  return sessionEditImpact(doc, editSessionInput(draft), testContext());
}

/** The months of a valid edit, their sums rounded to 2 dp. */
function months(result: SessionEditImpact) {
  if (!result.ok) throw new Error(`rejected: ${result.error}`);
  const rounded = <T extends { before: number; after: number }>(change: T): T => ({ ...change, before: round2(change.before), after: round2(change.after) });
  return result.months.map(({ month, kinds, total }) => ({ month, kinds: kinds.map(rounded), total: rounded(total) }));
}

function toast(result: SessionEditImpact): string {
  if (!result.ok) throw new Error(`rejected: ${result.error}`);
  return editedToast(result.months);
}

/** One Public Session of 38,40 kWh on 30 November 2026 for `amount` Kč. */
function publicNovember(amount: string): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  const input = { date: "2026-11-30", note: "", inputs: { kind: "public" as const, kwh: "38,4", amount, details: emptyPublicDetails() } };
  return apply(logSession(loaded.doc, input, testContext()));
}

/** December 2026 at 4,03 Kč/kWh: Home 20 → 80 % = 51,74 kWh (208,5122 Kč), then Public 38,40 kWh for 364,80 Kč. */
function december(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  let doc = apply(saveHomeCharging(loaded.doc, { price: "4,03", cap: "77", loss: "12" }, testContext()));
  doc = logPct(doc, "2026-12-01");
  const input = { date: "2026-12-02", note: "", inputs: { kind: "public" as const, kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } };
  return apply(logSession(doc, input, testContext()));
}

/** December's Home Session switched to Public. */
function madePublic(doc: Doc, change: Partial<SessionEditDraft>): SessionEditImpact {
  return impact(doc, { ...withDraftKind(doc, sessionEditDraft(doc, doc.sessions[0]!.id)!, "public"), ...change });
}

describe("the Session's cost", () => {
  it("is given before and after the edit, with the kind and kWh", () => {
    expect(impact(november(), { p2: "90" })).toMatchObject({
      ok: true,
      before: { kind: "home", cost: 51.74 * 10.92, estimate: false, kwh: 51.74 },
      after: { kind: "home", cost: 60.37 * 10.92, estimate: false, kwh: 60.37 },
    });
  });

  it("is given before the edit, with why it can't be saved, while the form is invalid", () => {
    expect(impact(november(), { p2: "10" })).toEqual({
      ok: false,
      before: { kind: "home", cost: 51.74 * 10.92, estimate: false, kwh: 51.74 },
      error: "Konečná procenta musí být větší než počáteční.",
    });
  });

  it("has both kinds after a kind change", () => {
    expect(madePublic(december(), { amount: "494,95" })).toMatchObject({
      before: { kind: "home", cost: 51.74 * 4.03 },
      after: { kind: "public", cost: 494.95, kwh: 51.74 },
    });
  });
});

describe("the cost before the edit, under the new one", () => {
  it.each([
    ["a changed cost", november(), { p2: "90" }, "předtím 565,00 Kč"],
    ["an invalid form", november(), { p2: "10" }, "předtím 565,00 Kč"],
    ["nothing changed", november(), {}, "beze změny"],
    ["another note only", november(), { note: "jen poznámka" }, "beze změny"],
    ["a change below 2 decimals", november(), { mode: "kwh" as const, kwh: "56,5", price: "10" }, "beze změny"],
    ["a free Session", publicNovember("0"), { amount: "10" }, "předtím zdarma"],
  ])("is said for %s", (_case, doc, change, text) => {
    expect(previousCostText(impact(doc, change), doc.sessions[0]!.kind)).toBe(text);
  });

  it("names the kind after a kind change, also while the amount is missing or the cost is the same", () => {
    const doc = december();

    for (const amount of ["494,95", "", "208,51"]) {
      expect(previousCostText(madePublic(doc, { amount }), "public")).toBe("předtím Doma 208,51 Kč");
    }
  });
});

describe("a month's sums", () => {
  it("are those that change, and always the Month total", () => {
    const result = impact(november(), { mode: "kwh", kwh: "54,95" }); // 600,054 Kč

    expect(months(result)).toEqual([
      { month: "2026-11", kinds: [{ kind: "home", before: 565, after: 600.05 }], total: { before: 565, after: 600.05 } },
    ]);
    expect(toast(result)).toBe("Uloženo · Listopad 2026: Celkem 565,00 → 600,05 Kč");
  });

  it("are both kinds' after a kind change", () => {
    const result = madePublic(december(), { amount: "494,95" });

    expect(months(result)).toEqual([
      {
        month: "2026-12",
        kinds: [{ kind: "home", before: 208.51, after: 0 }, { kind: "public", before: 364.8, after: 859.75 }],
        total: { before: 573.31, after: 859.75 },
      },
    ]);
    expect(toast(result)).toBe("Uloženo · Prosinec 2026: Celkem 573,31 → 859,75 Kč");
  });

  it("leave out a kind whose sum changes only below 2 decimals", () => {
    // 565,0008 Kč → 56,50 kWh × 10,00 Kč/kWh = 565,00 Kč
    expect(months(impact(november(), { mode: "kwh", kwh: "56,5", price: "10" }))).toEqual([
      { month: "2026-11", kinds: [], total: { before: 565, after: 565 } },
    ]);
  });

  it("are only the unchanged Month total when only the note changes", () => {
    expect(months(impact(november(), { note: "jen poznámka" }))).toEqual([
      { month: "2026-11", kinds: [], total: { before: 565, after: 565 } },
    ]);
  });
});

describe("a Session moving to another month", () => {
  it("touches both months: the one it leaves, then the one it joins", () => {
    const doc = logPct(november(), "2026-12-02", "30"); // 8,62 kWh × 10,92 = 94,1304 Kč

    const result = impact(doc, { date: "2026-12-05" });

    expect(previousCostText(result, "home")).toBe("beze změny");
    expect(months(result)).toEqual([
      { month: "2026-11", kinds: [{ kind: "home", before: 565, after: 0 }], total: { before: 565, after: 0 } },
      { month: "2026-12", kinds: [{ kind: "home", before: 94.13, after: 659.13 }], total: { before: 94.13, after: 659.13 } },
    ]);
    expect(toast(result)).toBe("Uloženo · Listopad 2026: Celkem 565,00 → 0,00 Kč, Prosinec 2026: Celkem 94,13 → 659,13 Kč");
  });

  it("starts an empty month at 0", () => {
    expect(months(impact(november(), { date: "2026-10-31" }))).toEqual([
      { month: "2026-11", kinds: [{ kind: "home", before: 565, after: 0 }], total: { before: 565, after: 0 } },
      { month: "2026-10", kinds: [{ kind: "home", before: 0, after: 565 }], total: { before: 0, after: 565 } },
    ]);
  });

  it("changes in each month only the sum of the kind it has there when the kind changes too", () => {
    const result = madePublic(december(), { amount: "494,95", date: "2026-11-30" });

    expect(months(result)).toEqual([
      { month: "2026-12", kinds: [{ kind: "home", before: 208.51, after: 0 }], total: { before: 573.31, after: 364.8 } },
      { month: "2026-11", kinds: [{ kind: "public", before: 0, after: 494.95 }], total: { before: 0, after: 494.95 } },
    ]);
    expect(toast(result)).toBe("Uloženo · Prosinec 2026: Celkem 573,31 → 364,80 Kč, Listopad 2026: Celkem 0,00 → 494,95 Kč");
  });
});

it("shows a change of a sum with the unit once", () => {
  expect(formatCostChange({ before: 964.8, after: 1251.24 })).toBe("964,80 → 1\u00a0251,24 Kč");
});
