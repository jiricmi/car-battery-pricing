import { describe, expect, it } from "vitest";
import {
  emptyPublicDetails,
  loadDocument,
  logSession,
  placeSuggestions,
  prefillFromPlace,
  type CommandContext,
  type CommandResult,
  type Doc,
  type PublicDetailsDraft,
} from "./index.ts";

let minute = 0;
/** 14 Dec 2026, each call a minute later, so `created` follows the order of logging. */
function testContext(): CommandContext {
  minute += 1;
  return { now: new Date(2026, 11, 14, 12, minute), newId: () => `id-${minute}` };
}

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function emptyDoc(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

/** Logs Public Sessions, each `[date, details]`, in the given order. */
function withPublic(doc: Doc, ...sessions: [string, Partial<PublicDetailsDraft>][]): Doc {
  return sessions.reduce(
    (current, [date, details]) =>
      apply(
        logSession(
          current,
          { date, note: "", inputs: { kind: "public", kwh: "20", amount: "100", details: { ...emptyPublicDetails(), ...details } } },
          testContext(),
        ),
      ),
    doc,
  );
}

describe("Place suggestions (spec case 29)", () => {
  it("merges Places by Matching, counted together and shown with the latest spelling", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", { place: "Humpolec, Shell u D1" }],
      ["2026-11-20", { place: "humpolec,  shell u d1 " }],
      ["2026-11-05", { place: "Humpolec, Shell u D1" }],
      ["2026-11-10", { place: "Brno, Lidl" }],
      ["2026-11-11", { place: "Brno, Lidl" }],
    );

    expect(placeSuggestions(doc, "")).toEqual(["humpolec,  shell u d1", "Brno, Lidl"]);
  });

  it("shows at most the 3 most used, ties by the most recent Session (date, then created)", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", { place: "Jihlava" }],
      ["2026-11-02", { place: "Jihlava" }],
      ["2026-11-03", { place: "Brno" }],
      ["2026-11-09", { place: "Olomouc" }],
      ["2026-11-09", { place: "Zlín" }],
      ["2026-11-04", { place: "Praha" }],
    );

    expect(placeSuggestions(doc, "")).toEqual(["Jihlava", "Zlín", "Olomouc"]);
  });

  it("while typing, shows the Places whose text contains the typed text, ignoring case, diacritics and whitespace", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", { place: "Humpolec, Shell u D1" }],
      ["2026-11-02", { place: "Humpolce" }],
      ["2026-11-03", { place: "Brno, Shell Vídeňská" }],
      ["2026-11-04", { place: "Žďár, Lidl" }],
    );

    expect(placeSuggestions(doc, "shell")).toEqual(["Brno, Shell Vídeňská", "Humpolec, Shell u D1"]);
    expect(placeSuggestions(doc, "SHELL")).toEqual(["Brno, Shell Vídeňská", "Humpolec, Shell u D1"]);
    expect(placeSuggestions(doc, " humpolec ")).toEqual(["Humpolec, Shell u D1"]);
    expect(placeSuggestions(doc, "videnska")).toEqual(["Brno, Shell Vídeňská"]);
    expect(placeSuggestions(doc, "zdar,  LIDL")).toEqual(["Žďár, Lidl"]);
    expect(placeSuggestions(doc, "humpolce")).toEqual(["Humpolce"]);
    expect(placeSuggestions(doc, "Ostrava")).toEqual([]);
  });

  it("leaves out Public Sessions without a Place and Home Sessions", () => {
    const doc = withPublic(emptyDoc(), ["2026-11-01", { place: "  " }], ["2026-11-02", { operator: "Shell" }]);

    expect(placeSuggestions(doc, "")).toEqual([]);
  });
});

describe("Prefill from a Place (spec case 30)", () => {
  const history = (): Doc =>
    withPublic(
      emptyDoc(),
      ["2026-11-10", { place: "Humpolec, Shell u D1", operator: "Shell", power: "150" }],
      ["2026-11-20", { place: "humpolec, shell u d1", operator: "Ionity", power: "350" }],
      ["2026-11-03", { place: "Humpolec, Shell u D1", operator: "ČEZ", power: "50" }],
      ["2026-11-20", { place: "Brno", operator: "PRE", power: "22" }],
    );

  it("fills the Place and the Operator and Rated power of the most recent Session there (date, then created)", () => {
    expect(prefillFromPlace(history(), "humpolec, shell u d1", emptyPublicDetails())).toEqual({
      ...emptyPublicDetails(),
      place: "humpolec, shell u d1",
      operator: "Ionity",
      power: "350",
    });
  });

  it("breaks a date tie by created", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-05", { place: "Brno", operator: "PRE" }],
      ["2026-11-05", { place: "Brno", operator: "MOL" }],
    );

    expect(prefillFromPlace(doc, "Brno", emptyPublicDetails()).operator).toBe("MOL");
  });

  it("does not overwrite an Operator or Rated power already filled in", () => {
    const typed = { ...emptyPublicDetails(), place: "Hum", operator: "Tesla" };
    expect(prefillFromPlace(history(), "humpolec, shell u d1", typed)).toEqual({
      ...typed,
      place: "humpolec, shell u d1",
      power: "350",
    });

    const otherPower = { ...emptyPublicDetails(), power: "7,4", powerOther: true };
    expect(prefillFromPlace(history(), "humpolec, shell u d1", otherPower)).toEqual({
      ...otherPower,
      place: "humpolec, shell u d1",
      operator: "Ionity",
    });

    const otherOperator = { ...emptyPublicDetails(), operator: "Hotel U Lípy", operatorOther: true };
    expect(prefillFromPlace(history(), "humpolec, shell u d1", otherOperator)).toEqual({
      ...otherOperator,
      place: "humpolec, shell u d1",
      power: "350",
    });
  });

  it("treats a picked jiný or ＋ Jiný… with an empty field as not filled in", () => {
    const empties = { ...emptyPublicDetails(), operatorOther: true, operator: " ", powerOther: true };

    expect(prefillFromPlace(history(), "Brno", empties)).toEqual({
      ...emptyPublicDetails(),
      place: "Brno",
      operator: "PRE",
      power: "22",
    });
  });

  it("prefills a Rated power that isn't a quick pick as jiný with the value", () => {
    const doc = withPublic(emptyDoc(), ["2026-11-01", { place: "Hotel", operator: "Hotel U Lípy", operatorOther: true, power: "7,4" }]);

    expect(prefillFromPlace(doc, "Hotel", emptyPublicDetails())).toEqual({
      ...emptyPublicDetails(),
      place: "Hotel",
      operator: "Hotel U Lípy",
      power: "7,4",
      powerOther: true,
    });
  });

  it("does not happen by typing: a known Place typed and logged keeps the Operator and Rated power empty", () => {
    const doc = withPublic(history(), ["2026-11-25", { place: "Brno" }]);

    const logged = doc.sessions.at(-1);
    expect(logged).toMatchObject({ kind: "public", place: "Brno", operator: "", power: null });
  });

  it("leaves the Operator and Rated power empty when the most recent Session there has none", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", { place: "Brno", operator: "PRE", power: "22" }],
      ["2026-11-02", { place: "Brno" }],
    );

    expect(prefillFromPlace(doc, "Brno", emptyPublicDetails())).toEqual({ ...emptyPublicDetails(), place: "Brno" });
  });
});
