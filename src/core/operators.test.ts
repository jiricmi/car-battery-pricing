import { describe, expect, it } from "vitest";
import {
  emptyPublicDetails,
  isPickedOperator,
  loadDocument,
  logSession,
  operatorGroups,
  operatorPicker,
  type CommandContext,
  type CommandResult,
  type Doc,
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

/** Logs Public Sessions, each `[date, operator]`, in the given order. */
function withPublic(doc: Doc, ...sessions: [string, string][]): Doc {
  return sessions.reduce(
    (current, [date, operator]) =>
      apply(
        logSession(
          current,
          { date, note: "", inputs: { kind: "public", kwh: "20", amount: "100", details: { ...emptyPublicDetails(), operator } } },
          testContext(),
        ),
      ),
    doc,
  );
}

const names = (options: { name: string }[]): string[] => options.map((option) => option.name);

describe("Operator groups (spec case 28)", () => {
  it("lists the built-in Operators in the fixed order when none is used, without an empty Vlastní", () => {
    const groups = operatorGroups(emptyDoc());

    expect(names(groups.czech)).toEqual([
      "ČEZ", "PRE", "E.ON", "innogy", "Tesla", "Teplárny Brno", "Lidl", "Shell", "Ionity", "MOL", "ORLEN", "Chargee",
    ]);
    expect(groups.czech[0]).toEqual({ name: "ČEZ", label: "ČEZ" });
    expect(groups.abroad).toEqual([
      { name: "GreenWay", label: "GreenWay (SK, PL)" },
      { name: "OMV", label: "OMV (AT)" },
      { name: "EnBW", label: "EnBW (DE)" },
    ]);
    expect(groups.custom).toEqual([]);
  });

  it("puts used Česko Operators first by count, ties by the most recent Session, then the fixed order", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", "Shell"],
      ["2026-11-05", "Shell"],
      ["2026-11-10", "PRE"],
      ["2026-11-02", "PRE"],
      ["2026-11-03", "Ionity"],
      ["2026-11-03", "MOL"],
    );

    expect(names(operatorGroups(doc).czech)).toEqual([
      "PRE", "Shell", "MOL", "Ionity", "ČEZ", "E.ON", "innogy", "Tesla", "Teplárny Brno", "Lidl", "ORLEN", "Chargee",
    ]);
  });

  it("orders Zahraničí the same way, never mixed with Česko", () => {
    const doc = withPublic(emptyDoc(), ["2026-11-01", "EnBW"], ["2026-11-02", "EnBW"], ["2026-11-03", "EnBW"]);

    const groups = operatorGroups(doc);

    expect(names(groups.abroad)).toEqual(["EnBW", "GreenWay", "OMV"]);
    expect(names(groups.czech)[0]).toBe("ČEZ");
  });

  it("collects custom Operators into Vlastní, merged by Matching and shown with the latest spelling", () => {
    const doc = withPublic(
      emptyDoc(),
      ["2026-11-01", "Hotel U Lípy"],
      ["2026-11-04", "hotel u  lipy "],
      ["2026-11-02", "HOTEL U LÍPY"],
      ["2026-11-20", "Penzion Na Kopci"],
    );

    expect(operatorGroups(doc).custom).toEqual([
      { name: "hotel u  lipy", label: "hotel u  lipy" },
      { name: "Penzion Na Kopci", label: "Penzion Na Kopci" },
    ]);
  });

  it("puts a name no longer in the built-in list into Vlastní", () => {
    const doc = withPublic(emptyDoc(), ["2026-11-01", "Pražská energetika"], ["2026-11-02", "Shell"]);

    const groups = operatorGroups(doc);

    expect(names(groups.custom)).toEqual(["Pražská energetika"]);
    expect(names(groups.czech)).not.toContain("Pražská energetika");
    expect(names(groups.czech)[0]).toBe("Shell");
  });

  it("ignores Public Sessions without an Operator", () => {
    const doc = withPublic(emptyDoc(), ["2026-11-01", ""], ["2026-11-02", ""]);

    expect(operatorGroups(doc).custom).toEqual([]);
    expect(names(operatorGroups(doc).czech)[0]).toBe("ČEZ");
  });
});

describe("Operator picker", () => {
  const picked = (operator: string, operatorOther = false) => ({ ...emptyPublicDetails(), operator, operatorOther });

  it("shows the first 6 of Česko collapsed; Další… counts the rest of Česko, Vlastní, Zahraničí and Jiný…", () => {
    const groups = operatorGroups(withPublic(emptyDoc(), ["2026-11-01", "Hotel U Lípy"]));

    const picker = operatorPicker(groups, emptyPublicDetails());

    expect(names(picker.collapsed)).toEqual(["ČEZ", "PRE", "E.ON", "innogy", "Tesla", "Teplárny Brno"]);
    expect(names(picker.rest)).toEqual(["Lidl", "Shell", "Ionity", "MOL", "ORLEN", "Chargee"]);
    expect(picker.hiddenCount).toBe(6 + 1 + 3 + 1);
    expect(picker.expanded).toBe(false);
  });

  it.each([
    ["nothing", false, picked("")],
    ["one of the first 6", false, picked("PRE")],
    ["the rest of Česko", true, picked("Shell")],
    ["Zahraničí", true, picked("EnBW")],
    ["a custom Operator", true, picked("Hotel U Lípy")],
    ["Jiný…", true, picked("", true)],
  ])("with %s picked, shows expanded: %j", (_case, expanded, details) => {
    expect(operatorPicker(operatorGroups(emptyDoc()), details).expanded).toBe(expanded);
  });

  it("marks a chip picked by Matching, a stored older spelling included, but none while Jiný… is picked", () => {
    expect(isPickedOperator({ name: "Hotel U Lípy", label: "Hotel U Lípy" }, picked("hotel u lipy"))).toBe(true);
    expect(isPickedOperator({ name: "Shell", label: "Shell" }, picked("Shell"))).toBe(true);
    expect(isPickedOperator({ name: "Shell", label: "Shell" }, picked("PRE"))).toBe(false);
    expect(isPickedOperator({ name: "Shell", label: "Shell" }, picked("Shell", true))).toBe(false);
    expect(isPickedOperator({ name: "Shell", label: "Shell" }, picked(""))).toBe(false);
  });
});
