import { describe, expect, it } from "vitest";
import {
  homeChargingToast,
  invalidHomeCharging,
  loadDocument,
  saveHomeCharging,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SaveHomeChargingInput,
} from "./index.ts";

function testContext(): CommandContext {
  let counter = 0;
  return { now: new Date("2026-11-30T21:15:00.000Z"), newId: () => `id-${++counter}` };
}

/** What a first run starts with: no price yet, Battery 77 kWh / 12 %. */
function firstRunDoc(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

function input(fields: Partial<SaveHomeChargingInput> = {}): SaveHomeChargingInput {
  return { price: "4,03", cap: "77", loss: "12", ...fields };
}

describe("saving Nabíjení doma in Nastavení (spec case 10)", () => {
  it.each([
    ["4,03", 4.03],
    ["4.03", 4.03],
    ["4,5", 4.5],
    ["5", 5],
  ])("saves the price %j as %d Kč/kWh", (raw, price) => {
    expect(apply(saveHomeCharging(firstRunDoc(), input({ price: raw }), testContext())).settings.price).toBe(price);
  });

  it("saves the price and the Battery together, typed with a decimal comma", () => {
    const after = apply(saveHomeCharging(firstRunDoc(), input({ price: "4,2", cap: "52,5", loss: "10,5" }), testContext()));

    expect(after.settings).toEqual({ price: 4.2, battery: { cap: 52.5, loss: 10.5 }, plans: {}, priceLists: [] });
  });

  it("keeps the Plans and the user's Price lists", () => {
    const before = firstRunDoc();
    const kept = {
      plans: { PRE: "GOLD" },
      priceLists: [
        { operator: "PRE", plan: "GOLD", monthlyFee: 0, planNote: "", validFrom: null, validTo: null, source: null, bands: [] },
      ],
    };

    const after = apply(saveHomeCharging({ ...before, settings: { ...before.settings, ...kept } }, input(), testContext()));

    expect(after.settings).toMatchObject(kept);
  });

  it("accepts the range limits: capacity 1 and 200 kWh, losses 0 and 50 %", () => {
    expect(saveHomeCharging(firstRunDoc(), input({ cap: "1", loss: "0" }), testContext()).ok).toBe(true);
    expect(saveHomeCharging(firstRunDoc(), input({ cap: "200", loss: "50" }), testContext()).ok).toBe(true);
  });

  it("returns a new document and leaves the given one untouched", () => {
    const before = firstRunDoc();
    const snapshot = JSON.parse(JSON.stringify(before)) as Doc;

    const result = saveHomeCharging(before, input({ loss: "10" }), testContext());

    expect(before).toEqual(snapshot);
    expect(result).toEqual({ ok: true, doc: { ...snapshot, settings: { ...snapshot.settings, price: 4.03, battery: { cap: 77, loss: 10 } } } });
  });

  it.each([
    ["an empty price", { price: "" }, "Zadejte cenu za kWh."],
    ["an empty price, even when only the Battery changes", { price: "", loss: "10" }, "Zadejte cenu za kWh."],
    ["text as price", { price: "abc" }, "Cena musí být číslo, např. 4,03."],
    ["a zero price", { price: "0" }, "Cena musí být větší než 0."],
    ["a negative price", { price: "-4" }, "Cena musí být větší než 0."],
    ["a price with 3 decimals", { price: "4,035" }, "Cena může mít nejvýš 2 desetinná místa."],
    ["capacity below 1 kWh", { cap: "0,9" }, "Kapacita musí být od 1 do 200 kWh."],
    ["capacity above 200 kWh", { cap: "200,1" }, "Kapacita musí být od 1 do 200 kWh."],
    ["an empty capacity", { cap: "" }, "Zadejte kapacitu baterie."],
    ["text as capacity", { cap: "hodně" }, "Kapacita musí být číslo, např. 52,5."],
    ["negative losses", { loss: "-1" }, "Ztráty musí být od 0 do 50 %."],
    ["losses above 50 %", { loss: "50,5" }, "Ztráty musí být od 0 do 50 %."],
    ["empty losses", { loss: "" }, "Zadejte ztráty při nabíjení."],
    ["text as losses", { loss: "málo" }, "Ztráty musí být číslo, např. 12."],
  ])("rejects %s and changes nothing", (_case, fields, error) => {
    expect(saveHomeCharging(firstRunDoc(), input(fields), testContext())).toEqual({ ok: false, error });
  });
});

describe("the toast after saving Nastavení", () => {
  const saved = apply(saveHomeCharging(firstRunDoc(), input(), testContext()));

  it("lists what changed", () => {
    const after = apply(saveHomeCharging(saved, input({ price: "4,2", loss: "10" }), testContext()));

    expect(homeChargingToast(saved, after)).toBe("Uloženo: cena 4,03 → 4,20 Kč/kWh, ztráty 12 → 10 %");
  });

  it("lists a capacity change", () => {
    const after = apply(saveHomeCharging(saved, input({ cap: "52,5" }), testContext()));

    expect(homeChargingToast(saved, after)).toBe("Uloženo: kapacita 77 → 52,5 kWh");
  });

  it("shows the first price set", () => {
    expect(homeChargingToast(firstRunDoc(), saved)).toBe("Uloženo: cena – → 4,03 Kč/kWh");
  });

  it("says Beze změny when nothing changed", () => {
    const after = apply(saveHomeCharging(saved, input({ price: "4.03", cap: "77,0" }), testContext()));

    expect(homeChargingToast(saved, after)).toBe("Beze změny");
  });
});

describe("the invalid fields of Nabíjení doma", () => {
  it.each<[Partial<SaveHomeChargingInput>, string[]]>([
    [{}, []],
    [{ price: "0" }, ["price"]],
    [{ price: "4,033" }, ["price"]],
    [{ cap: "201" }, ["cap"]],
    [{ loss: "51" }, ["loss"]],
    [{ price: "x", cap: "77", loss: "-1" }, ["price", "loss"]],
    [{ price: "x", cap: "0", loss: "x" }, ["price", "cap", "loss"]],
  ])("with %j typed are %j", (fields, invalid) => {
    expect(invalidHomeCharging(input(fields))).toEqual(invalid);
  });
});
