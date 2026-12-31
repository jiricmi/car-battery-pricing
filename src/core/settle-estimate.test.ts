// Settling an Estimate in the Session editor (docs/spec.md §5.3): confirming
// it, the invoiced amount, the Idle amount, and what the editor shows.
import { describe, expect, it } from "vitest";
import {
  bandCards,
  editSession,
  editSessionInput,
  emptyPublicDetails,
  estimateCalculation,
  idleField,
  loadDocument,
  logSession,
  sessionEditDraft,
  sessionEditImpact,
  withDraftEdit,
  withDraftKind,
  type CommandContext,
  type Doc,
  type PublicDetailsDraft,
  type PublicInputs,
  type Session,
  type SessionEditDraft,
} from "./index.ts";

/** Evening of 15 Jan 2027 in local time. */
function testContext(now = new Date(2027, 0, 15, 21, 15)): CommandContext {
  return { now, newId: () => "id-1" };
}

const updated = testContext().now.toISOString();

type Typed = Partial<Omit<PublicInputs, "kind" | "details"> & PublicDetailsDraft>;

/** One Public Session: 38,40 kWh at PRE, 150 kW for 34 minutes on 2026-12-15, so an Estimate of 545,60 Kč. */
function logged(typed: Typed = {}): { doc: Doc; draft: SessionEditDraft } {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  const { kwh = "38,4", amount = "", band, current, idle, ...details } = typed;
  const typedDetails = { ...emptyPublicDetails(), operator: "PRE", power: "150", duration: "34", ...details };
  const inputs = { kind: "public" as const, kwh, amount, band, current, idle, details: typedDetails };
  return opened(logSession(loaded.doc, { date: "2026-12-15", note: "", inputs }, testContext()));
}

/** The document after a command, and its only Session in the editor. */
function opened(result: ReturnType<typeof logSession>): { doc: Doc; draft: SessionEditDraft } {
  if (!result.ok) throw new Error(`rejected: ${result.error}`);
  return { doc: result.doc, draft: sessionEditDraft(result.doc, "id-1")! };
}

const save = (doc: Doc, draft: SessionEditDraft) => opened(editSession(doc, editSessionInput(draft), testContext()));
const saved = (doc: Doc, draft: SessionEditDraft) => save(doc, draft).doc.sessions[0]!;

const withDetails = (draft: SessionEditDraft, details: Partial<PublicDetailsDraft>): SessionEditDraft =>
  withDraftEdit(draft, { details: { ...draft.details, ...details } });

/** A Price list of PRE START with only UFC, at 20 Kč/kWh, replaces the one the Estimate came from. */
function repriced(doc: Doc, plan = "START"): Doc {
  const ufc = { name: "UFC", current: null, minKw: null, maxKw: null, pricePerKwh: 20, freeMinutes: 30, feePerMinute: 2 };
  const list = { operator: "PRE", plan, monthlyFee: 0, planNote: "", validFrom: "2025-12-01", validTo: null, source: null, bands: [ufc] };
  return { ...doc, settings: { ...doc.settings, priceLists: [list] } };
}

describe("confirming an Estimate", () => {
  it("keeps the amount, the calculation and the Idle amount and removes the mark", () => {
    const { doc, draft } = logged({ idle: "40" });
    const [session] = doc.sessions;

    expect(session).toMatchObject({ amount: 585.6, idle: 40, estimate: true });
    expect(saved(repriced(doc), withDraftEdit(draft, { confirmed: true }))).toEqual({ ...session, estimate: false, updated });
  });

  it("goes together with an Idle amount added first", () => {
    const { doc, draft } = logged();
    const confirmed = withDraftEdit(withDraftEdit(draft, { idle: "40" }), { confirmed: true });

    expect(saved(doc, confirmed)).toMatchObject({ amount: 585.6, idle: 40, pricing: { band: "UFC" }, estimate: false });
    expect(sessionEditImpact(doc, editSessionInput(confirmed), testContext())).toMatchObject({
      ok: true,
      before: { cost: 545.6, estimate: true },
      after: { cost: 585.6, estimate: false },
    });
  });

  it("gives way to an invoiced amount typed after it, and replaces one typed before", () => {
    const { doc, draft } = logged();
    const confirmed = withDraftEdit(draft, { confirmed: true });

    expect(saved(doc, withDraftEdit(confirmed, { amount: "512,3" }))).toMatchObject({ amount: 512.3, pricing: null, estimate: false });
    expect(saved(doc, withDraftEdit(withDraftEdit(draft, { amount: "512,3" }), { confirmed: true }))).toMatchObject({
      amount: 545.6,
      pricing: { band: "UFC" },
      estimate: false,
    });
  });

  it("is off again once what the amount is worked out from changes, not with the note or Place", () => {
    const confirmed = withDraftEdit(logged().draft, { confirmed: true });

    for (const change of [{ publicKwh: "40" }, { idle: "40" }, { date: "2026-12-16" }, { band: "AC" }]) {
      expect(withDraftEdit(confirmed, change).confirmed).toBe(false);
    }
    for (const details of [{ duration: "50" }, { power: "50" }, { operator: "ČEZ" }]) {
      expect(withDetails(confirmed, details).confirmed).toBe(false);
    }
    expect(withDetails(withDraftEdit(confirmed, { note: "x" }), { place: "Humpolec" }).confirmed).toBe(true);
  });
});

describe("a confirmed Estimate", () => {
  /** Confirmed with an Idle amount of 40 Kč: 585,60 Kč. */
  function confirmed() {
    const { doc, draft } = logged({ idle: "40" });
    return save(doc, withDraftEdit(draft, { confirmed: true }));
  }

  it("opens with its amount as an entered one", () => {
    expect(confirmed().draft.amount).toBe("585,6");
  });

  it("keeps the calculation and Idle amount through an edit of the note or Place", () => {
    const { doc, draft } = confirmed();
    const [session] = doc.sessions;

    expect(saved(repriced(doc), withDetails(withDraftEdit(draft, { note: "x" }), { place: "Humpolec" }))).toEqual({
      ...session,
      note: "x",
      place: "Humpolec",
      updated,
    });
  });

  it("keeps them when what it was worked out from changes; the amount is never recalculated", () => {
    const { doc, draft } = confirmed();
    const { pricing } = doc.sessions[0] as Extract<Session, { kind: "public" }>;

    for (const changed of [
      withDraftEdit(draft, { publicKwh: "40" }),
      withDraftEdit(draft, { date: "2026-12-16" }),
      withDetails(draft, { duration: "50" }),
      withDetails(draft, { power: "50" }),
      withDetails(draft, { operator: "ČEZ" }),
      withDraftKind(doc, withDraftKind(doc, draft, "home"), "public"),
    ]) {
      expect(saved(doc, changed)).toMatchObject({ amount: 585.6, idle: 40, pricing, estimate: false });
    }
  });

  it("loses them with another amount, or saved as Home", () => {
    const { doc, draft } = confirmed();

    expect(saved(doc, withDraftEdit(draft, { amount: "600" }))).toMatchObject({ amount: 600, idle: null, pricing: null });
    const priced = { ...doc, settings: { ...doc.settings, price: 4 } };
    const home = save(priced, withDraftKind(priced, draft, "home"));
    expect(home.doc.sessions[0]).not.toHaveProperty("pricing");
    const back = withDraftEdit(withDraftKind(home.doc, home.draft, "public"), { amount: "585,6" });
    expect(saved(home.doc, back)).toMatchObject({ amount: 585.6, idle: null, pricing: null });
  });

  it("shows no bands, calculation or Idle amount, edited too", () => {
    const first = confirmed();
    const { doc, draft } = save(first.doc, withDraftEdit(first.draft, { publicKwh: "40" }));

    for (const form of [draft, withDraftEdit(draft, { amount: "" }), withDetails(draft, { power: "50" })]) {
      expect(bandCards(doc, form)).toBeNull();
      expect(idleField(doc, form)).toBeNull();
      expect(estimateCalculation(doc, form)).toBeNull();
    }
  });

  it("can't be left without an amount", () => {
    const { doc, draft } = confirmed();

    expect(editSession(doc, editSessionInput(withDraftEdit(draft, { amount: "" })), testContext())).toEqual({
      ok: false,
      error: "Zadejte zaplacenou částku.",
    });
  });
});

describe("the Price bands in the Session editor", () => {
  const card = (doc: Doc, draft: SessionEditDraft, name: string) => bandCards(doc, draft)!.cards.find(({ band }) => band === name);

  it("are the same as in Zápis while the Price list is", () => {
    const { doc, draft } = logged();
    const { id: _id, ...asLogged } = draft;

    expect(bandCards(doc, draft)).toEqual(bandCards(doc, asLogged));
    expect(card(doc, draft, "UFC")).toMatchObject({ selected: true, amount: "≈ 545,60 Kč" });
  });

  it("show the Estimate's own terms after the Price list changed, until what picks the Price list does", () => {
    const { doc, draft } = logged();
    const changed = repriced(doc);

    expect(bandCards(changed, draft)).toEqual({
      title: "Pásmo: ceník PRE START, platí od 1. 12. 2025",
      cards: [
        {
          band: "UFC",
          selected: true,
          amount: "≈ 545,60 Kč",
          terms: "14 Kč/kWh · 30 min zdarma, pak 2 Kč/min · podle zápisu",
          over: "z toho 4 min navíc = 8,00 Kč",
        },
      ],
      hint: null,
      freeMinutes: null,
    });
    expect(bandCards(changed, withDraftEdit(draft, { date: "2026-12-16" }))).toMatchObject({
      title: "Pásmo: ceník PRE START, platí od 1. 12. 2025",
      cards: [{ band: "UFC", selected: true, amount: "≈ 776,00 Kč" }],
    });
  });

  it("offer the Estimate's band even when the Price list valid now hasn't got it, or there's none", () => {
    const { doc, draft } = logged({ band: "AC" });

    expect(bandCards(repriced(doc), draft)!.cards).toMatchObject([
      { band: "AC", selected: true, amount: "≈ 345,60 Kč" },
      { band: "UFC", selected: false, amount: "≈ 776,00 Kč" },
    ]);
    const withoutList = { ...doc, settings: { ...doc.settings, plans: { PRE: "ZRUŠENÝ" } } };
    expect(bandCards(withoutList, draft)).toMatchObject({ title: "Pásmo: ceník PRE START, podle zápisu", cards: [{ band: "AC", selected: true }] });
  });

  it("are titled by the valid Price list after a Plan change, the Estimate's own card marked", () => {
    const { doc, draft } = logged();

    const cards = bandCards(withPlan(doc, "GOLD"), draft)!;
    expect(cards.title).toBe("Pásmo: ceník PRE GOLD, platí od 1. 12. 2025");
    expect(cards.cards.map(({ terms, selected }) => [terms, selected])).toEqual([
      ["7 Kč/kWh · 180 min zdarma, pak 0,50 Kč/min", false],
      ["10 Kč/kWh · 60 min zdarma, pak 1 Kč/min", false],
      ["14 Kč/kWh · 30 min zdarma, pak 2 Kč/min · podle zápisu", true],
    ]);
  });

  it("each show what saving with them would store", () => {
    const { doc, draft } = logged();
    const changed = repriced(withPlan(doc, "GOLD"), "GOLD");

    for (const { band, amount } of bandCards(changed, draft)!.cards) {
      const picked = withDraftEdit(draft, { band });
      expect(card(changed, picked, band)).toMatchObject({ selected: true, amount });
      expect(estimateCalculation(changed, picked)!.text).toContain(amount.replace("≈ ", "= "));
    }
  });

  it("have none selected after a date change without a Rated power, until one is tapped or the date is back", () => {
    const { doc, draft } = logged({ power: "", band: "UFC" });
    const moved = withDraftEdit(draft, { date: "2026-12-16" });

    expect(bandCards(doc, moved)!.cards.map(({ selected }) => selected)).toEqual([false, false, false]);
    expect(bandCards(doc, moved)!.hint).toBe("Vyberte pásmo ceníku, nebo zadejte částku.");
    expect(card(doc, withDraftEdit(moved, { band: "DC" }), "DC")).toMatchObject({ selected: true });
    expect(card(doc, withDraftEdit(moved, { date: "2026-12-15" }), "UFC")).toMatchObject({ selected: true });
  });

  it("drop a band picked in this edit with another Rated power", () => {
    const { doc, draft } = logged();
    const moved = withDetails(withDraftEdit(draft, { band: "AC" }), { power: "50" });

    expect(card(doc, moved, "DC")).toMatchObject({ selected: true });
    expect(saved(doc, moved)).toMatchObject({ pricing: { band: "DC" }, amount: 460.8 });
  });

  it("aren't there for an entered amount, a confirmed Estimate too, but are for Home switched to Public", () => {
    const entered = logged({ amount: "500" });
    expect(bandCards(entered.doc, withDraftEdit(entered.draft, { amount: "" }))).toBeNull();
    const { doc, draft } = logged();
    const confirmed = save(doc, withDraftEdit(draft, { confirmed: true }));
    expect(bandCards(confirmed.doc, confirmed.draft)).toBeNull();

    const inputs = { mode: "kwh" as const, kwh: "10" };
    const priced = { ...doc, sessions: [], settings: { ...doc.settings, price: 4 } };
    const home = opened(logSession(priced, { date: "2026-12-15", note: "", inputs }, testContext()));
    const toPublic = withDetails(withDraftKind(home.doc, home.draft, "public"), { operator: "PRE", power: "150", duration: "34" });
    expect(card(home.doc, toPublic, "UFC")).toMatchObject({ selected: true, amount: "≈ 148,00 Kč" });
    expect(idleField(home.doc, toPublic)).toMatchObject({ open: false });
    expect(estimateCalculation(home.doc, toPublic)).toBeNull();
  });
});

describe("the calculation of an Estimate", () => {
  it("shows the kWh, the minutes over the free ones and the Price list with the band", () => {
    const { doc, draft } = logged();

    expect(estimateCalculation(doc, draft)).toEqual({
      text: "38,40 kWh × 14 Kč + 4 min × 2 Kč = 545,60 Kč",
      source: "Ceník PRE START, pásmo UFC",
    });
  });

  it("follows the form: no minutes over, with an Idle amount", () => {
    const { doc, draft } = logged();
    const edited = withDetails(withDraftEdit(draft, { idle: "40,5" }), { duration: "30" });

    expect(estimateCalculation(repriced(doc), edited)!.text).toBe("38,40 kWh × 14 Kč + prostoj 40,50 Kč = 578,10 Kč");
    expect(saved(repriced(doc), edited)).toMatchObject({ amount: 578.1, idle: 40.5, estimate: true });
  });

  it("stays to compare with while the invoiced amount is typed", () => {
    const { doc, draft } = logged();

    expect(estimateCalculation(doc, withDraftEdit(draft, { amount: "512,3" }))!.text).toContain("= 545,60 Kč");
  });

  it("is missing while it can't be worked out", () => {
    const { doc, draft } = logged();

    expect(estimateCalculation(doc, withDetails(draft, { duration: "" }))).toBeNull();
    expect(estimateCalculation(doc, withDraftEdit(draft, { idle: "0" }))).toBeNull();
    expect(estimateCalculation(doc, withDraftKind(doc, draft, "home"))).toBeNull();
  });
});

describe("the Idle amount field", () => {
  /** Zápis as typed. */
  const zapis = (operator: string, typed: { amount?: string; idle?: string } = {}) => {
    const { doc, draft } = logged();
    const { id: _id, idle: _idle, ...form } = draft;
    return idleField(doc, { ...form, ...typed, details: { ...form.details, operator } });
  };

  it("is offered in Zápis with an Estimate, closed until opened, with the Operator's hint", () => {
    expect(zapis("PRE")).toEqual({ open: false, hint: expect.stringMatching(/^PRE počítá stání/) });
    expect(zapis("ČEZ", { idle: "" })).toEqual({ open: true, hint: "ČEZ účtuje 2 Kč/min od 11. minuty po konci nabíjení." });
    expect(zapis("Shell", { idle: "40" })).toEqual({ open: true, hint: null });
  });

  it("isn't there with an entered amount or without a Price list", () => {
    expect(zapis("PRE", { amount: "500", idle: "40" })).toBeNull();
    expect(zapis("Ionity")).toBeNull();
    expect(zapis("")).toBeNull();
  });

  it("is always open for an Estimate in the Session editor, only there", () => {
    const { doc, draft } = logged();

    expect(idleField(doc, withDraftEdit(draft, { amount: "500" }))).toMatchObject({ open: true });
    const entered = logged({ amount: "500" });
    expect(idleField(entered.doc, entered.draft)).toBeNull();
  });
});

/** The user has picked another Plan of PRE since. */
function withPlan(doc: Doc, plan: string): Doc {
  return { ...doc, settings: { ...doc.settings, plans: { PRE: plan } } };
}
