// The display of the Session editor (docs/spec.md §5.3): what the edited
// Session comes to.
import { describe, expect, it } from "vitest";
import {
  editPreview,
  emptyPublicDetails,
  loadDocument,
  logSession,
  saveHomeCharging,
  sessionEditDraft,
  withDraftEdit,
  withDraftKind,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SessionEditDraft,
  type SessionInputs,
} from "./index.ts";

/** Evening of 14 Dec 2026 in local time. */
function testContext(): CommandContext {
  return { now: new Date(2026, 11, 14, 21, 15), newId: () => "id-1" };
}

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function setHome(doc: Doc, price: string, cap: string, loss: string): Doc {
  return apply(saveHomeCharging(doc, { price, cap, loss }, testContext()));
}

/** A document with one Session logged at 4,03 Kč/kWh, 77 kWh and 12 %; Nastavení has changed since. */
function logged(inputs: SessionInputs): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  const doc = apply(logSession(setHome(loaded.doc, "4,03", "77", "12"), { date: "2026-12-01", note: "", inputs }, testContext()));
  return setHome(doc, "9", "50", "0");
}

const home = (): Doc => logged({ mode: "pct", p1: "20", p2: "80" });

/** PRE UFC: 38,40 kWh × 14 Kč + 4 min × 2 Kč = 545,60 Kč. */
const estimate = (): Doc =>
  logged({ kind: "public", kwh: "38,4", amount: "", details: { ...emptyPublicDetails(), operator: "PRE", power: "150", duration: "34" } });

function preview(doc: Doc, change: Partial<SessionEditDraft> = {}, kind?: SessionEditDraft["kind"]) {
  const draft = sessionEditDraft(doc, "id-1")!;
  return editPreview(doc, withDraftEdit(kind ? withDraftKind(doc, draft, kind) : draft, change), testContext());
}

describe("a Home Session", () => {
  it("comes to its own price, capacity and losses, not the current ones", () => {
    expect(preview(home(), { p2: "90" })).toEqual({
      kwh: 60.37,
      price: 4.03,
      cost: 60.37 * 4.03,
      estimate: false,
      battery: { before: 20, after: 90 },
      minutes: null,
      problem: null,
      invalid: [],
    });
  });

  it.each([
    ["price", { price: "0" }, "Cena musí být větší než 0."],
    ["cap", { cap: "770" }, "Kapacita musí být od 1 do 200 kWh."],
    ["loss", { loss: "x" }, "Ztráty musí být číslo, např. 12."],
  ])("says what is wrong with what applied when it was logged: %s", (field, change, problem) => {
    // The battery doesn't depend on it.
    expect(preview(home(), change)).toMatchObject({ kwh: field === "price" ? 51.74 : null, cost: null, problem, invalid: [field], battery: { before: 20, after: 80 } });
  });

  it("doesn't show an empty field as invalid", () => {
    expect(preview(home(), { price: "" })).toMatchObject({ problem: "Zadejte cenu za kWh.", invalid: [] });
  });

  it("ignores the capacity and losses outside pct mode", () => {
    expect(preview(home(), { mode: "kwh", kwh: "10", cap: "770" })).toMatchObject({ kwh: 10, cost: 10 * 4.03, problem: null, invalid: [], battery: null });
  });

  it("marks all wrong fields, the date too", () => {
    expect(preview(home(), { date: "2027-01-01", p2: "10", price: "x" }).invalid).toEqual(["date", "p2", "price"]);
  });
});

describe("a Public Session", () => {
  it("comes to its Estimate by its own terms, with the minutes", () => {
    const doc = estimate();
    const ufc = { name: "UFC", current: null, minKw: null, maxKw: null, pricePerKwh: 20, freeMinutes: 30, feePerMinute: 2 };
    const list = { operator: "PRE", plan: "START", monthlyFee: 0, planNote: "", validFrom: "2025-12-01", validTo: null, source: null, bands: [ufc] };
    const repriced = { ...doc, settings: { ...doc.settings, priceLists: [list] } };

    expect(preview(repriced)).toMatchObject({
      kwh: 38.4,
      cost: 545.6,
      estimate: true,
      minutes: { labels: [{ text: "30 min zdarma" }, { text: "4 min navíc" }] },
      problem: null,
    });
  });

  it("isn't an Estimate once confirmed, or with an invoiced amount", () => {
    expect(preview(estimate(), { confirmed: true })).toMatchObject({ cost: 545.6, estimate: false });
    expect(preview(estimate(), { amount: "512,3" })).toMatchObject({ cost: 512.3, estimate: false, minutes: null });
  });

  it("needs an amount after a switch from Home", () => {
    expect(preview(home(), {}, "public")).toMatchObject({ cost: null, battery: null, problem: "Zadejte zaplacenou částku.", invalid: [] });
    expect(preview(home(), { amount: "494,95" }, "public")).toMatchObject({ kwh: 51.74, price: 494.95 / 51.74, cost: 494.95 });
  });
});
