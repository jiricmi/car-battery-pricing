import { describe, expect, it } from "vitest";
import {
  deleteSession,
  editSession,
  editSessionInput,
  emptyPublicDetails,
  isPickedRatedPower,
  loadDocument,
  logSession,
  monthSums,
  RATED_POWER_PICKS,
  sessionEditDraft,
  saveHomeCharging,
  type CommandContext,
  type CommandResult,
  type Doc,
  type LogSessionInput,
  type SessionEditDraft,
  draftNotes,
  withDraftField,
  withDraftKind,
  withDraftMode,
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

/** The default document (Battery 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return setHome(loaded.doc, price);
}

/** Saves Nastavení: the price and the Battery. */
function setHome(doc: Doc, price: string, cap = "77", loss = "12"): Doc {
  return apply(saveHomeCharging(doc, { price, cap, loss }, testContext()));
}

function log(doc: Doc, input: Omit<LogSessionInput, "note">): Doc {
  return apply(logSession(doc, { note: "", ...input }, testContext()));
}

/** The editor draft of the last logged Session. */
function draftOfLast(doc: Doc): SessionEditDraft {
  const draft = sessionEditDraft(doc, doc.sessions[doc.sessions.length - 1]!.id);
  if (!draft) throw new Error("the Session exists");
  return draft;
}

/** A document with one Public Session with the Duration as typed. */
function publicDocWithDuration(duration: string): Doc {
  return log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), duration } } });
}

function save(doc: Doc, draft: SessionEditDraft, ctx = testContext()): Doc {
  return apply(editSession(doc, editSessionInput(draft), ctx));
}

describe("editing a pct Session (spec case 8)", () => {
  it("recalculates kWh from the Session's cap/loss snapshot, not the current Battery", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = setHome(doc, "4,03", "50", "5");

    const draft = draftOfLast(doc);
    expect(draft).toMatchObject({ mode: "pct", p1: "20", p2: "80", cap: "77", loss: "12", price: "4,03" });

    const edited = save(doc, { ...draft, p2: "90" });

    // 70 % of 77 kWh + 12 % = 60,368 → 60,37 kWh
    expect(edited.sessions[0]).toMatchObject({ mode: "pct", p1: 20, p2: 90, cap: 77, loss: 12, kwh: 60.37, price: 4.03 });
  });
});

describe("switching a Session to pct mode", () => {
  it("takes cap/loss from the Battery when the Session has no snapshot, with a note; keeps the price", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });
    doc = setHome(doc, "5,00", "50", "5");

    const draft = withDraftMode(doc, draftOfLast(doc), "pct");
    expect(draft).toMatchObject({ mode: "pct", cap: "50", loss: "5", price: "4,03" });
    expect(draftNotes(draft).snapshot).toBe("Kapacita a ztráty převzaty z Nastavení");

    const edited = save(doc, { ...draft, p1: "20", p2: "80" });

    // 60 % of 50 kWh + 5 % = 31,5 kWh
    expect(edited.sessions[0]).toMatchObject({ mode: "pct", p1: 20, p2: 80, cap: 50, loss: 5, kwh: 31.5, price: 4.03 });
  });

  it("keeps the taken cap/loss editable", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });
    doc = setHome(doc, "4,03", "52", "10");

    const draft = { ...withDraftMode(doc, draftOfLast(doc), "pct"), p1: "20", p2: "80", loss: "0" };

    expect(save(doc, draft).sessions[0]).toMatchObject({ cap: 52, loss: 0, kwh: 31.2 });
  });

  it("keeps the Session's own snapshot when switching away from pct and back", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = setHome(doc, "4,03", "50", "5");

    const draft = withDraftMode(doc, withDraftMode(doc, draftOfLast(doc), "kwh"), "pct");

    expect(draft).toMatchObject({ cap: "77", loss: "12" });
    expect(draftNotes(draft).snapshot).toBeNull();
  });

  it("drops the cap/loss snapshot when switched away from pct", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });

    const edited = save(doc, { ...withDraftMode(doc, draftOfLast(doc), "meter"), start: "1250,5", end: "1268,9" });

    expect(edited.sessions[0]).toEqual({
      id: doc.sessions[0]!.id,
      date: "2026-11-30",
      kind: "home",
      kwh: 18.4,
      price: 4.03,
      note: "",
      created: doc.sessions[0]!.created,
      updated: testContext().now.toISOString(),
      mode: "meter",
      start: 1250.5,
      end: 1268.9,
    });
  });
});

describe("a Battery changed after logging (spec case 8, via the edit path)", () => {
  it("leaves earlier Sessions alone, even when one is opened and saved unchanged", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = setHome(doc, "4,03", "40", "0");

    const saved = save(doc, draftOfLast(doc));

    expect(saved.sessions[0]).toMatchObject({ cap: 77, loss: 12, kwh: 51.74, price: 4.03 });
  });
});

describe("saving an edit", () => {
  it("keeps created, sets updated, trims the note and moves the Session to its new date", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });
    const later = testContext(new Date(2026, 11, 14, 22, 0));

    const edited = save(doc, { ...draftOfLast(doc), date: "2026-12-01", note: "  opraveno  " }, later);

    expect(edited.sessions[0]).toMatchObject({
      date: "2026-12-01",
      note: "opraveno",
      created: doc.sessions[0]!.created,
      updated: later.now.toISOString(),
    });
  });

  it.each([
    ["a future date", { date: "2026-12-15" }, "Datum nemůže být v budoucnosti."],
    ["an empty price", { price: "" }, "Zadejte cenu za kWh."],
    ["a zero price", { price: "0" }, "Cena musí být větší než 0."],
    ["a price with 3 decimals", { price: "4,035" }, "Cena může mít nejvýš 2 desetinná místa."],
    ["a capacity out of range", { cap: "0,5" }, "Kapacita musí být od 1 do 200 kWh."],
    ["losses out of range", { loss: "51" }, "Ztráty musí být od 0 do 50 %."],
    ["invalid pct inputs", { p1: "80", p2: "20" }, "Konečná procenta musí být větší než počáteční."],
  ])("rejects %s", (_, change, error) => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });

    expect(editSession(doc, editSessionInput({ ...draftOfLast(doc), ...change }), testContext())).toEqual({ ok: false, error });
  });

  it("ignores cap/loss outside pct mode", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });

    expect(save(doc, { ...draftOfLast(doc), kwh: "12" }).sessions[0]).toMatchObject({ mode: "kwh", kwh: 12 });
  });

  it("rejects a Session that no longer exists", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });

    expect(editSession(doc, editSessionInput({ ...draftOfLast(doc), id: "gone" }), testContext())).toEqual({
      ok: false,
      error: "Nabíjení už neexistuje.",
    });
  });
});

describe("editing a Public Session", () => {
  function publicDoc(): Doc {
    return log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } });
  }

  function publicDocAt(place: string): Doc {
    return log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), place } } });
  }

  it("opens with its own fields: kWh and amount as typed", () => {
    expect(draftOfLast(publicDoc())).toMatchObject({ kind: "public", publicKwh: "38,4", amount: "364,8" });
  });

  it("opens with its details as stored", () => {
    expect(draftOfLast(publicDocAt("Humpolec, Shell u D1")).details).toMatchObject({ place: "Humpolec, Shell u D1" });
    expect(draftOfLast(publicDoc()).details).toEqual(emptyPublicDetails());
  });

  function publicDocWithPower(power: string): Doc {
    return log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), power } } });
  }

  it.each([
    ["150", { power: "150", powerOther: false }],
    ["22", { power: "22", powerOther: false }],
    ["7,4", { power: "7,4", powerOther: true }],
    ["100", { power: "100", powerOther: true }],
    ["", { power: "", powerOther: false }],
  ])("opens a stored Rated power %j on its quick pick, or as jiný with the value", (power, expected) => {
    expect(draftOfLast(publicDocWithPower(power)).details).toMatchObject(expected);
  });

  it.each([
    ["150", [150]],
    ["22", [22]],
    ["7,4", []],
    ["100", []],
    ["", []],
  ])("opens a stored Rated power %j with the quick pick chip %j picked", (power, picked) => {
    const details = draftOfLast(publicDocWithPower(power)).details;

    expect(RATED_POWER_PICKS.filter((pick) => isPickedRatedPower(pick, details))).toEqual(picked);
  });

  it("picks no quick pick chip while jiný is selected, even with a quick pick's value typed", () => {
    expect(isPickedRatedPower(150, { ...emptyPublicDetails(), power: "150", powerOther: true })).toBe(false);
    expect(isPickedRatedPower(150, { ...emptyPublicDetails(), power: "150", powerOther: false })).toBe(true);
  });

  it("saves a change of only the Rated power and marks it updated", () => {
    const doc = publicDocWithPower("150");
    const draft = draftOfLast(doc);

    const edited = save(doc, { ...draft, details: { ...draft.details, power: "7,4", powerOther: true } });

    expect(edited.sessions[0]).toEqual({ ...doc.sessions[0], power: 7.4, updated: testContext().now.toISOString() });
  });

  it("rejects an invalid Rated power", () => {
    const doc = publicDocWithPower("150");
    const draft = draftOfLast(doc);

    expect(editSession(doc, editSessionInput({ ...draft, details: { ...draft.details, power: "7,45", powerOther: true } }), testContext())).toEqual({
      ok: false,
      error: "Výkon může mít nejvýš 1 desetinné místo.",
    });
  });

  it.each([
    ["34", "34"],
    ["0:34:10", "0:34:10"],
    ["1:55", "1:55"],
    ["115", "1:55"],
    ["60", "1:00"],
    ["1:05:09", "1:05:09"],
    ["", ""],
  ])("opens the Duration logged as %j as %j, saved unchanged (spec case 56)", (typed, shown) => {
    const doc = publicDocWithDuration(typed);
    const draft = draftOfLast(doc);

    expect(draft.details.duration).toBe(shown);
    expect(save(doc, draft).sessions[0]).toEqual({ ...doc.sessions[0], updated: testContext().now.toISOString() });
  });

  it("saves a change of only the Duration, the cost unchanged, and clears it", () => {
    const doc = publicDocWithDuration("34");
    const draft = draftOfLast(doc);
    const withDuration = (duration: string) => save(doc, { ...draft, details: { ...draft.details, duration } }).sessions[0];

    expect(withDuration("0:34:10")).toEqual({ ...doc.sessions[0], duration: 2050, updated: testContext().now.toISOString() });
    expect(withDuration("")).toMatchObject({ duration: null, amount: 364.8 });
  });

  it("rejects an invalid Duration", () => {
    const doc = publicDocWithDuration("34");
    const draft = draftOfLast(doc);

    expect(editSession(doc, editSessionInput({ ...draft, details: { ...draft.details, duration: "0" } }), testContext())).toEqual({
      ok: false,
      error: "Doba musí být větší než 0.",
    });
  });

  it("saves the changed kWh and amount, without price or mode", () => {
    const doc = publicDoc();

    const edited = save(doc, { ...draftOfLast(doc), publicKwh: "40,004", amount: "0", note: " zdarma " });

    expect(edited.sessions[0]).toEqual({
      id: doc.sessions[0]!.id,
      date: "2026-11-30",
      kind: "public",
      kwh: 40,
      amount: 0,
      note: "zdarma",
      created: doc.sessions[0]!.created,
      updated: testContext().now.toISOString(),
      place: "",
      operator: "",
      power: null,
      duration: null,
      idle: null,
      pricing: null,
      estimate: false,
    });
  });

  it("saves a change of only the Place, trimmed, and marks it updated; costs and month sums unchanged (spec case 32)", () => {
    const doc = publicDoc();
    const draft = draftOfLast(doc);

    const edited = save(doc, { ...draft, details: { ...draft.details, place: " Humpolec, Shell u D1  " } });

    expect(edited.sessions[0]).toEqual({
      ...doc.sessions[0],
      place: "Humpolec, Shell u D1",
      updated: testContext().now.toISOString(),
    });
    expect(monthSums(edited, "2026-11")).toEqual(monthSums(doc, "2026-11"));
  });

  it("saves a change of only the Operator and marks it updated; month sums unchanged (spec case 32)", () => {
    const doc = publicDoc();
    const draft = draftOfLast(doc);

    const edited = save(doc, { ...draft, details: { ...draft.details, operator: "eon", operatorOther: true } });

    expect(edited.sessions[0]).toEqual({ ...doc.sessions[0], operator: "E.ON", updated: testContext().now.toISOString() });
    expect(monthSums(edited, "2026-11")).toEqual(monthSums(doc, "2026-11"));
  });

  it("opens a custom Operator as picked, not as Jiný… text, and saves it unchanged", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), operator: "hotel u lipy" } } });
    const draft = draftOfLast(doc);

    expect(draft.details).toMatchObject({ operator: "hotel u lipy", operatorOther: false });
    expect(save(doc, draft).sessions[0]).toMatchObject({ operator: "hotel u lipy" });
  });

  it("saves a cleared Place as not filled in", () => {
    const doc = publicDocAt("Humpolec");
    const draft = draftOfLast(doc);

    expect(save(doc, { ...draft, details: { ...draft.details, place: "  " } }).sessions[0]).toMatchObject({ place: "" });
  });

  it("saves while the Price per kWh isn't set", () => {
    const loaded = loadDocument(null, testContext());
    if (!loaded.ok) throw new Error("the default document always loads");
    const doc = log(loaded.doc, { date: "2026-11-30", inputs: { kind: "public", kwh: "20", amount: "100", details: emptyPublicDetails() } });

    expect(save(doc, { ...draftOfLast(doc), amount: "120" }).sessions[0]).toMatchObject({ amount: 120 });
  });

  it.each([
    ["an empty amount", { amount: "" }, "Zadejte zaplacenou částku."],
    ["an amount with 3 decimals", { amount: "12,345" }, "Částka může mít nejvýš 2 desetinná místa."],
    ["kWh 0", { publicKwh: "0" }, "Množství musí být větší než 0 kWh."],
  ])("rejects %s", (_, change, error) => {
    const doc = publicDoc();

    expect(editSession(doc, editSessionInput({ ...draftOfLast(doc), ...change }), testContext())).toEqual({ ok: false, error });
  });
});

describe("deleting a Session", () => {
  it("removes only that Session", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });
    doc = log(doc, { date: "2026-11-02", inputs: { mode: "kwh", kwh: "5" } });
    const [kept, extra] = doc.sessions;

    const deleted = apply(deleteSession(doc, { id: extra!.id }, testContext()));

    expect(deleted.sessions).toEqual([kept]);
  });

  it("rejects a Session that no longer exists", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });

    expect(deleteSession(doc, { id: "gone" }, testContext())).toEqual({ ok: false, error: "Nabíjení už neexistuje." });
  });
});

describe("switching a Session between Home and Public (spec case 11)", () => {
  it("Home → Public prefills kWh from the Home calculation with a hint; the amount stays empty and required", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });

    const draft = withDraftKind(doc, draftOfLast(doc), "public");

    expect(draft).toMatchObject({ kind: "public", publicKwh: "51,74", amount: "" });
    expect(draftNotes(draft).publicKwh).toBe("Převzato z výpočtu Doma, zkontrolujte podle dokladu.");
    expect(editSession(doc, editSessionInput(draft), testContext())).toEqual({ ok: false, error: "Zadejte zaplacenou částku." });
    expect(save(doc, { ...draft, amount: "0" }).sessions[0]).toMatchObject({ kind: "public", kwh: 51.74, amount: 0 });
  });

  it("Public → Home gives Odečet with the Public kWh and the current price, with a note", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } });
    doc = setHome(doc, "4,20");

    const draft = withDraftKind(doc, draftOfLast(doc), "home");

    expect(draft).toMatchObject({ kind: "home", mode: "kwh", kwh: "38,4", price: "4,2" });
    expect(draftNotes(draft).snapshot).toBe("Cena převzata z Nastavení");
    expect(save(doc, draft).sessions[0]).toMatchObject({ kind: "home", mode: "kwh", kwh: 38.4, price: 4.2 });
  });

  it("Public → Home → pct takes the price, capacity and losses from Nastavení", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } });
    doc = setHome(doc, "4,20", "50", "5");

    const draft = withDraftMode(doc, withDraftKind(doc, draftOfLast(doc), "home"), "pct");

    expect(draft).toMatchObject({ mode: "pct", price: "4,2", cap: "50", loss: "5" });
    expect(draftNotes(draft).snapshot).toBe("Cena, kapacita a ztráty převzaty z Nastavení");
  });

  it("Home → Public → Home restores the Home values, without notes", () => {
    let doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });
    doc = setHome(doc, "4,20", "50", "5");
    const original = draftOfLast(doc);

    const draft = withDraftKind(doc, { ...withDraftKind(doc, original, "public"), amount: "500" }, "home");

    expect(draft).toMatchObject({ kind: "home", mode: "pct", p1: "20", p2: "80", price: "4,03", cap: "77", loss: "12" });
    expect(draftNotes(draft)).toEqual({ publicKwh: null, snapshot: null });
    expect(save(doc, draft).sessions[0]).toEqual(save(doc, original).sessions[0]);
  });

  it("Public → Home → Public restores the Public values", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: emptyPublicDetails() } });

    const home = { ...withDraftKind(doc, draftOfLast(doc), "home"), kwh: "40" };
    const draft = withDraftKind(doc, home, "public");

    expect(draft).toMatchObject({ kind: "public", publicKwh: "38,4", amount: "364,8" });
    expect(draftNotes(draft).publicKwh).toBeNull();
  });

  it("Public → Home → Public restores the Place and Operator (spec case 31)", () => {
    const details = { place: "Humpolec", operator: "Hotel U Lípy" };
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), ...details } } });

    const draft = withDraftKind(doc, withDraftKind(doc, draftOfLast(doc), "home"), "public");

    expect(draft.details).toMatchObject(details);
    expect(save(doc, draft).sessions[0]).toMatchObject({ kind: "public", ...details });
  });

  it("drops the Place and Operator when saved as Home (spec case 31)", () => {
    const details = { place: "Humpolec", operator: "Shell" };
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), ...details } } });

    const saved = save(doc, withDraftKind(doc, draftOfLast(doc), "home")).sessions[0];

    expect(saved).toMatchObject({ kind: "home", mode: "kwh", kwh: 38.4 });
    expect(saved).not.toHaveProperty("place");
    expect(saved).not.toHaveProperty("operator");
    expect(saved).not.toHaveProperty("power");
  });

  it("Public → Home → Public restores the Rated power, saved as Home drops it (spec case 31)", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), power: "7,4" } } });
    const home = withDraftKind(doc, draftOfLast(doc), "home");

    const draft = withDraftKind(doc, home, "public");

    expect(draft.details).toEqual({ ...emptyPublicDetails(), power: "7,4", powerOther: true });
    expect(save(doc, draft).sessions[0]).toMatchObject({ kind: "public", power: 7.4 });
    expect(save(doc, home).sessions[0]).not.toHaveProperty("power");
  });

  it("Public → Home → Public restores the Duration, saved as Home drops it", () => {
    const doc = publicDocWithDuration("0:34:10");
    const home = withDraftKind(doc, draftOfLast(doc), "home");

    expect(save(doc, withDraftKind(doc, home, "public")).sessions[0]).toMatchObject({ kind: "public", duration: 2050 });
    const saved = save(doc, home).sessions[0];
    for (const field of ["duration", "idle", "pricing", "estimate"]) expect(saved).not.toHaveProperty(field);
  });

  it("Home → Public starts with empty details (spec case 31)", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "kwh", kwh: "10" } });

    const draft = withDraftKind(doc, draftOfLast(doc), "public");

    expect(draft.details).toEqual(emptyPublicDetails());
    expect(save(doc, { ...draft, amount: "100" }).sessions[0]).toMatchObject({ kind: "public", place: "", operator: "", power: null });
  });

  it("keeps a Public kWh typed over the prefill when switched to Home and back", () => {
    const doc = log(docWithPrice("4,03"), { date: "2026-11-30", inputs: { mode: "pct", p1: "20", p2: "80" } });

    const typed = withDraftField(withDraftKind(doc, draftOfLast(doc), "public"), "publicKwh", "50");
    const draft = withDraftKind(doc, withDraftKind(doc, typed, "home"), "public");

    expect(draft.publicKwh).toBe("50");
    expect(draftNotes(draft).publicKwh).toBeNull();
  });
});
