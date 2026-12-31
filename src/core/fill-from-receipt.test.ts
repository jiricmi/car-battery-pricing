import { describe, expect, it } from "vitest";
import {
  bandCards,
  emptyPublicDetails,
  fillFromReceipt,
  loadDocument,
  logPreview,
  logSession,
  receiptFailureText,
  takeOffered,
  withReceiptDraftEdit,
  type CommandContext,
  type Doc,
  type PublicDetailsDraft,
  type ReceiptDraft,
  type ReceiptText,
} from "./index.ts";
import * as sample from "./receipt/receipt-fixtures.ts";
import { plain } from "./receipt/receipt-fixtures.ts";

const NOW = new Date(2026, 11, 23, 12, 0);
const TODAY = "2026-12-23";
const FROM_RECEIPT = "receipt: Z dokladu";
const FROM_HISTORY = "history: Podle posledního nabíjení na tomto místě";

/** A document with Public Sessions with these details, logged in this order. */
function docWith(...sessions: Partial<PublicDetailsDraft>[]): Doc {
  const ctx = (index: number): CommandContext => ({ now: new Date(2026, 11, 1, 12, index), newId: () => `id-${index}` });
  const loaded = loadDocument(null, ctx(0));
  if (!loaded.ok) throw new Error("the default document always loads");
  return sessions.reduce((doc, details, index) => {
    const inputs = { kind: "public", kwh: "20", amount: "100", details: { ...emptyPublicDetails(), ...details } } as const;
    const logged = logSession(doc, { date: "2026-11-01", note: "", inputs }, ctx(index));
    if (!logged.ok) throw new Error(logged.error);
    return logged.doc;
  }, loaded.doc);
}

function emptyDraft(typed: Partial<ReceiptDraft> = {}): ReceiptDraft {
  return {
    kind: "public",
    mode: "pct",
    date: TODAY,
    note: "",
    p1: "",
    p2: "",
    kwh: "",
    start: "",
    end: "",
    publicKwh: "",
    amount: "",
    details: emptyPublicDetails(),
    startedOn: TODAY,
    receiptNotes: {},
    ...typed,
  };
}

const details = (typed: Partial<PublicDetailsDraft>): PublicDetailsDraft => ({ ...emptyPublicDetails(), ...typed });

function fill(draft: ReceiptDraft, receipt: ReceiptText, doc: Doc = docWith()): ReceiptDraft {
  const filled = fillFromReceipt(doc, draft, receipt, NOW);
  if (!filled.ok) throw new Error(filled.error);
  return filled.draft;
}

/** Each field's note: its kind, shown as an icon, and its text. */
const notes = (draft: ReceiptDraft) =>
  Object.fromEntries(Object.entries(draft.receiptNotes).map(([field, note]) => [field, `${note.kind}: ${note.text}`]));

describe("Filling the draft from a Receipt (spec case 50)", () => {
  it("fills in every field found, with a note under each", () => {
    const draft = fill(emptyDraft(), sample.EON_APP);

    expect(draft).toMatchObject({
      date: "2026-12-21",
      publicKwh: "40,95",
      amount: "409,47",
      details: details({ place: "E.ON Kaufland Horní Lhota nad Lužnicí", operator: "E.ON" }),
    });
    expect(notes(draft)).toEqual({
      date: FROM_RECEIPT,
      publicKwh: FROM_RECEIPT,
      duration: "empty: Doba na dokladu není.",
      amount: FROM_RECEIPT,
      place: FROM_RECEIPT,
      operator: FROM_RECEIPT,
      power: "empty: Výkon stanice na dokladu není.",
    });
    expect(logPreview(docWith(), draft, { now: NOW, newId: () => "id" }).canLog).toBe(true);
  });

  it("rounds the kWh to 2 decimals", () => {
    expect(fill(emptyDraft(), plain("Energie 18,9610 kWh")).publicKwh).toBe("18,96");
  });

  it("selects a quick pick or jiný for the Rated power", () => {
    const power = (kw: string) => fill(emptyDraft(), plain(`Energie 18 kWh\nTyp 2 AC ${kw} kW`)).details;
    expect(power("22")).toMatchObject({ power: "22", powerOther: false });
    expect(power("7,4")).toMatchObject({ power: "7,4", powerOther: true });
  });

  it("says why a field is empty", () => {
    const draft = fill(
      emptyDraft(),
      plain("Start 20.12.2026\nEnergie 12,40 kWh\nEnergie 15,20 kWh\nCelkem 18,41 €\nAC 22 kW\nDC 50 kW"),
    );
    expect(notes(draft)).toEqual({
      date: FROM_RECEIPT,
      publicKwh: "empty: Na dokladu je víc různých hodnot kWh.",
      duration: "empty: Doba na dokladu není.",
      amount: "empty: Částka na dokladu není v Kč.",
      place: "empty: Název stanice se nepodařilo poznat.",
      operator: "empty: Provozovatel na dokladu není.",
      power: "empty: Na dokladu je víc různých výkonů stanice.",
    });
    expect(notes(fill(emptyDraft(), plain("Start 24.12.2026\nEnergie 3096 kWh\nCelkem 120 Kč")))).toMatchObject({
      date: "empty: Datum na dokladu je v budoucnosti.",
      publicKwh: "empty: Hodnotu kWh se nepodařilo spolehlivě přečíst.",
    });
  });

  it("says when the digits can't be trusted", () => {
    const receipt = plain("Start 20.12.2026\nCelková částka 40947 CZK\nEnergie 40,95 kWh");
    expect(notes(fill(emptyDraft(), receipt)).amount).toBe("empty: Částku se nepodařilo spolehlivě přečíst.");
  });

  it("leaves the kind, the Home inputs and the note alone", () => {
    const draft = fill(emptyDraft({ kind: "home", mode: "kwh", kwh: "12", note: "dovolená" }), sample.PRE_APP);
    expect(draft).toMatchObject({ kind: "home", mode: "kwh", kwh: "12", note: "dovolená", publicKwh: "19,24" });
  });

  it("keeps typed values and offers the Receipt's", () => {
    const typed = emptyDraft({
      date: "2026-12-20",
      publicKwh: "40",
      amount: "400",
      details: details({ place: "Lhota", operator: "ČEZ", power: "50", duration: "34" }),
    });
    const draft = fill(typed, plain("Doba 01:55:00\nStart 21.12.2026\nEnergie 40,95 kWh\nCelkem 409,47 Kč\nStanice: Zelený park\nCZ*PRE*E1234\nAC 22 kW"));

    expect({ ...draft, receiptNotes: {} }).toEqual({ ...typed, current: "AC" });
    expect(notes(draft)).toEqual({
      date: "offered: Na dokladu je 21. 12. 2026.",
      publicKwh: "offered: Na dokladu je 40,95 kWh.",
      duration: "offered: Na dokladu je 1:55.",
      amount: "offered: Na dokladu je 409,47 Kč.",
      place: "offered: Na dokladu je „Zelený park“.",
      operator: "offered: Na dokladu je PRE.",
      power: "offered: Na dokladu je 22 kW.",
    });
    expect(draft.receiptNotes.amount).toMatchObject({ kind: "offered" });
  });

  it("offers nothing when the typed value is the Receipt's", () => {
    const typed = emptyDraft({ amount: "409.470", publicKwh: "40,95", details: details({ operator: "e.on", operatorOther: true }) });
    const draft = fill(typed, sample.EON_APP);
    expect(draft).toMatchObject({ amount: "409.470", details: { operator: "e.on", operatorOther: true } });
    expect(notes(draft)).toMatchObject({ amount: FROM_RECEIPT, publicKwh: FROM_RECEIPT, operator: FROM_RECEIPT });
  });

  it("fills in a picked but empty jiný / Jiný… and a cleared date", () => {
    const draft = fill(emptyDraft({ date: "", details: details({ operatorOther: true, powerOther: true }) }), sample.PRE_APP);
    expect(draft.date).toBe("2026-12-21");
    expect(draft.details).toMatchObject({ operator: "PRE", operatorOther: false, power: "22", powerOther: false });
  });

  it("fills in a date left on the day the form was started", () => {
    const yesterday = emptyDraft({ date: "2026-12-22", startedOn: "2026-12-22" });
    expect(fill(yesterday, sample.PRE_APP).date).toBe("2026-12-21");
    expect(fill(yesterday, plain("Energie 12,00 kWh")).date).toBe("2026-12-22");
    expect(fill({ ...yesterday, date: "2026-12-20" }, sample.PRE_APP).date).toBe("2026-12-20");
  });

  it("takes the offered value", () => {
    const draft = takeOffered(docWith(), fill(emptyDraft({ amount: "400" }), sample.EON_APP), "amount");
    expect(draft.amount).toBe("409,47");
    expect(notes(draft).amount).toBe(FROM_RECEIPT);
    expect(takeOffered(docWith(), draft, "publicKwh")).toEqual(draft);
  });

  it("drops a field's note once it's edited, and only that one", () => {
    const filled = fill(emptyDraft(), sample.PRE_APP);

    const kwh = withReceiptDraftEdit(filled, { publicKwh: "19" });
    expect(kwh.publicKwh).toBe("19");
    expect(Object.keys(kwh.receiptNotes).sort()).toEqual(["amount", "date", "duration", "operator", "place", "power"]);

    const operator = withReceiptDraftEdit(filled, { details: { ...filled.details, operator: "ČEZ" } });
    expect(Object.keys(operator.receiptNotes).sort()).toEqual(["amount", "date", "duration", "place", "power", "publicKwh"]);
    expect(withReceiptDraftEdit(filled, { note: "x" }).receiptNotes).toEqual(filled.receiptNotes);
  });
});

describe("A second Receipt (spec case 50)", () => {
  const second = plain("Energie 12,00 kWh");

  it("clears the values of the first, also those it doesn't have", () => {
    const draft = fill(fill(emptyDraft(), sample.EON_APP), second);
    expect({ ...draft, receiptNotes: {} }).toEqual(emptyDraft({ publicKwh: "12", current: null }));
    expect(notes(draft)).toMatchObject({ date: "empty: Datum na dokladu není.", amount: "empty: Částka na dokladu není." });
  });

  it("keeps edited and typed values, also typed ones equal to the first Receipt's", () => {
    const first = fill(emptyDraft({ amount: "409,47", details: details({ place: "Lhota" }) }), sample.EON_APP);
    const draft = fill(withReceiptDraftEdit(first, { publicKwh: "41" }), second);
    expect(draft).toMatchObject({ publicKwh: "41", amount: "409,47", date: TODAY, details: { place: "Lhota", operator: "" } });
    expect(notes(draft).publicKwh).toBe("offered: Na dokladu je 12,00 kWh.");
  });

  it("clears a taken value and the values from history", () => {
    const doc = docWith({ place: "Lidl Horní Lhota", power: "50" });
    const receipt = plain("Energie 30,00 kWh\nCelkem 300,00 Kč\nLidl Horní Lhota");
    const first = takeOffered(doc, fill(emptyDraft({ amount: "100" }), receipt, doc), "amount");
    expect(first).toMatchObject({ amount: "300", details: { power: "50" } });
    expect(fill(first, second, doc)).toMatchObject({ amount: "", details: emptyPublicDetails() });
  });
});

describe("From history (spec case 49)", () => {
  const PLACE = "Zelený park";
  const doc = docWith({ place: PLACE, operator: "ČEZ", power: "150" }, { place: PLACE, operator: "Shell", power: "11", powerOther: true });

  it("fills an empty Operator and Rated power as after tapping the Place", () => {
    const draft = fill(emptyDraft(), plain("Energie 30,00 kWh\nzeleny park"), doc);
    expect(draft.details).toEqual(details({ place: PLACE, operator: "Shell", power: "11", powerOther: true }));
    expect(notes(draft)).toMatchObject({ place: FROM_RECEIPT, operator: FROM_HISTORY, power: FROM_HISTORY });
  });

  it("never replaces what the Receipt or the user filled in", () => {
    const draft = fill(emptyDraft({ details: details({ power: "50" }) }), plain("Energie 30,00 kWh\nZelený park\nCZ*PRE*E1234"), doc);
    expect(draft.details).toMatchObject({ operator: "PRE", power: "50" });
    expect(notes(draft)).toMatchObject({ operator: FROM_RECEIPT, power: "empty: Výkon stanice na dokladu není." });
  });

  it("goes by the Place in the form, not the Receipt's", () => {
    const typed = emptyDraft({ details: details({ place: "zelený park" }) });
    const draft = fill(typed, plain("Energie 30,00 kWh\nStanice: Vymyšlená"), doc);
    expect(draft.details).toMatchObject({ place: "zelený park", operator: "Shell" });
  });

  describe("when the user edits the Place", () => {
    const filled = fill(emptyDraft(), plain("Energie 30,00 kWh\nZelený park"), doc);
    const edit = (draft: ReceiptDraft, change: Partial<PublicDetailsDraft>) =>
      withReceiptDraftEdit(draft, { details: { ...draft.details, ...change } });

    it("clears the values and notes from history", () => {
      const edited = edit(filled, { place: "Zelený park 2" });
      expect(edited.details).toEqual(details({ place: "Zelený park 2" }));
      expect(notes(edited)).toMatchObject({ operator: "empty: Provozovatel na dokladu není.", power: "empty: Výkon stanice na dokladu není." });
      expect(edit(filled, { place: "" }).details).toEqual(emptyPublicDetails());
      // Typing it back doesn't prefill.
      expect(edit(edited, { place: PLACE }).details).toEqual(details({ place: PLACE }));
    });

    it("keeps them while the Place is still the same by Matching", () => {
      const edited = edit(filled, { place: "zeleny  park " });
      expect(edited.details).toMatchObject({ operator: "Shell", power: "11" });
      expect(notes(edited)).toMatchObject({ operator: FROM_HISTORY, power: FROM_HISTORY });
    });

    it("keeps edited and typed ones and the Receipt's", () => {
      expect(edit(edit(filled, { operator: "PRE" }), { place: "Lhota" }).details).toEqual(details({ place: "Lhota", operator: "PRE" }));
      const typed = fill(emptyDraft({ details: details({ power: "50" }) }), plain("Energie 30,00 kWh\nZelený park\nCZ*PRE*E1234"), doc);
      expect(edit(typed, { place: "Lhota" }).details).toMatchObject({ operator: "PRE", power: "50" });
    });
  });

  it("follows the Place when the Receipt's is taken", () => {
    const known = docWith({ place: "Lhota", operator: "ČEZ", power: "50" }, { place: PLACE, operator: "Shell" });
    const kept = fill(emptyDraft({ details: details({ place: "Lhota" }) }), plain("Energie 30,00 kWh\nStanice: Zelený park"), known);
    expect(kept.details).toMatchObject({ operator: "ČEZ", power: "50" });

    const taken = takeOffered(known, kept, "place");
    expect(taken.details).toEqual(details({ place: PLACE, operator: "Shell" }));
    expect(notes(taken)).toMatchObject({ place: FROM_RECEIPT, operator: FROM_HISTORY, power: "empty: Výkon stanice na dokladu není." });
  });
});

describe("Receipts that fill in nothing (spec case 51)", () => {
  it("says why and gives no draft to replace the form with", () => {
    expect(fillFromReceipt(docWith(), emptyDraft(), sample.SEVERAL_SESSIONS, NOW)).toEqual({
      ok: false,
      error: "Na dokladu je víc nabíjení. Zapište je po jednom, třeba ze snímku detailu v aplikaci.",
    });
    expect(fillFromReceipt(docWith(), emptyDraft(), plain("Dobrý den"), NOW)).toEqual({
      ok: false,
      error:
        "Na obrázku se nepodařilo přečíst žádné údaje o nabíjení. Zkuste ostřejší snímek, nebo je vyplňte ručně.",
    });
  });

  it("has a text for a file that can't be opened", () => {
    expect(receiptFailureText("password")).toBe("PDF je chráněný heslem. Pořiďte snímek obrazovky otevřeného dokladu a vyberte ten.");
    expect(receiptFailureText("unreadable")).toBe("Soubor se nepodařilo otevřít. Vyberte obrázek nebo PDF.");
  });
});

describe("The Duration and AC / DC from a Receipt (spec case 62)", () => {
  const selected = (draft: ReceiptDraft) => bandCards(docWith(), draft)?.cards.find((card) => card.selected)?.band;
  const DC_22 = plain("Energie 10,00 kWh\nDoba 50 min\nCZ*PRE*E1234\nDC 22 kW");

  it("logs a PRE screenshot without typing: Doba filled in, the band selected", () => {
    const draft = fill(emptyDraft(), sample.PRE_APP);
    expect(draft.details.duration).toBe("2:36:10");
    expect(notes(draft).duration).toBe(FROM_RECEIPT);
    expect(selected(draft)).toBe("AC");
    // 19,24 × 9, within the 180 free minutes.
    expect(logPreview(docWith(), draft, { now: NOW, newId: () => "id" })).toMatchObject({ canLog: true, estimate: true, cost: 173.16 });
  });

  it("says why Doba is empty", () => {
    const note = (lines: string) => notes(fill(emptyDraft(), plain(`Energie 10,00 kWh\n${lines}`))).duration;
    expect(note("Doba 50 min\nTrvání 55 min")).toBe("empty: Doba na dokladu není jednoznačná.");
    expect(note("Doba 38:12")).toBe("empty: Dobu se nepodařilo spolehlivě přečíst.");
  });

  it("keeps a typed Doba and offers the Receipt's, unless it's the same", () => {
    const typed = (duration: string) => fill(emptyDraft({ details: details({ duration }) }), DC_22);
    expect(notes(typed("0:50")).duration).toBe(FROM_RECEIPT);
    expect(typed("0:50").details.duration).toBe("0:50");
    expect(notes(typed("45")).duration).toBe("offered: Na dokladu je 50 min.");
    expect(takeOffered(docWith(), typed("45"), "duration").details.duration).toBe("50");
  });

  it("clears both with a second Receipt, but not an edited Doba", () => {
    const second = plain("Energie 12,00 kWh\nCZ*PRE*E1234\nTyp 2 - 22 kW");
    const first = fill(emptyDraft(), DC_22);
    expect(selected(first)).toBe("DC");
    const cleared = fill(first, second);
    expect(cleared.details.duration).toBe("");
    expect(selected(cleared)).toBe("AC");
    const edited = withReceiptDraftEdit(first, { details: { ...first.details, duration: "60" } });
    expect(edited.receiptNotes.duration).toBeUndefined();
    expect(fill(edited, second).details.duration).toBe("60");
  });

  it("uses AC / DC for an Operator and Rated power typed afterwards", () => {
    const draft = fill(emptyDraft(), plain("Energie 10,00 kWh\nKonektor CCS DC"));
    expect(selected(withReceiptDraftEdit(draft, { details: details({ operator: "PRE", power: "22" }) }))).toBe("DC");
  });

  it("estimates nothing when the Receipt has an amount", () => {
    const draft = fill(emptyDraft(), plain("Energie 40,95 kWh\nCelkem 409,47 Kč\nDoba 50 min\nStanice: E.ON Kaufland Lhota\nDC 50 kW"));
    expect(selected(draft)).toBeUndefined();
    expect(logPreview(docWith(), draft, { now: NOW, newId: () => "id" })).toMatchObject({ canLog: true, estimate: false });
  });
});
