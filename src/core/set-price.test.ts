import { describe, expect, it } from "vitest";
import { loadDocument, setPrice, type CommandContext, type Doc } from "./index.ts";

function testContext(): CommandContext {
  let counter = 0;
  return { now: new Date("2026-11-30T21:15:00.000Z"), newId: () => `id-${++counter}` };
}

/** What a first run starts with: no price set yet. */
function firstRunDoc(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

describe("setting the Price per kWh", () => {
  it.each([
    ["4,03", 4.03],
    ["4.03", 4.03],
    ["4,5", 4.5],
    ["5", 5],
  ])("saves %j as %d Kč/kWh", (raw, price) => {
    const result = setPrice(firstRunDoc(), { price: raw }, testContext());

    expect(result.ok && result.doc.settings.price).toBe(price);
  });

  it("returns a new document and leaves the given one untouched", () => {
    const before = firstRunDoc();
    const snapshot = JSON.parse(JSON.stringify(before)) as Doc;

    const result = setPrice(before, { price: "4,03" }, testContext());

    expect(before).toEqual(snapshot);
    expect(result).toEqual({ ok: true, doc: { ...snapshot, settings: { price: 4.03 } } });
  });

  it.each([
    ["", "Zadejte cenu za kWh."],
    ["abc", "Cena musí být číslo, např. 4,03."],
    ["0", "Cena musí být větší než 0."],
    ["-4", "Cena musí být větší než 0."],
    ["4,035", "Cena může mít nejvýš 2 desetinná místa."],
  ])("rejects %j with a message and changes nothing", (raw, error) => {
    expect(setPrice(firstRunDoc(), { price: raw }, testContext())).toEqual({ ok: false, error });
  });
});
