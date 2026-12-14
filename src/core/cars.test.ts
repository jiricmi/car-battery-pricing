import { describe, expect, it } from "vitest";
import {
  addCar,
  carUsage,
  deleteCar,
  editCar,
  lastUsedCarId,
  loadDocument,
  logSession,
  setPrice,
  type CommandContext,
  type CommandResult,
  type Doc,
  type LogSessionInput,
} from "./index.ts";

/** IDs stay unique across contexts, like `crypto.randomUUID()`. */
let idCounter = 0;

/** Evening of 30 Nov 2026 in local time. */
function testContext(now = new Date(2026, 10, 30, 21, 15)): CommandContext {
  return { now, newId: () => `id-${++idCounter}` };
}

/** Empty storage: the default Car "Moje auto", 77 kWh, 12 %. */
function defaultDoc(): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return loaded.doc;
}

function apply(result: CommandResult): Doc {
  if (!result.ok) throw new Error(`command rejected: ${result.error}`);
  return result.doc;
}

/** A 20 → 80 % Session today. */
function pctInput(carId: string): LogSessionInput {
  return { date: "2026-11-30", carId, note: "", inputs: { mode: "pct", p1: "20", p2: "80" } };
}

describe("adding a Car", () => {
  it("appends it with a new ID, the trimmed name and capacity/losses typed with a decimal comma", () => {
    const doc = defaultDoc();
    const ctx: CommandContext = { now: new Date(2026, 10, 30), newId: () => "zoe" };

    const after = apply(addCar(doc, { name: "  Zoe ", cap: "52,5", loss: "10" }, ctx));

    expect(after.cars).toEqual([...doc.cars, { id: "zoe", name: "Zoe", cap: 52.5, loss: 10 }]);
  });

  it("accepts the range limits: capacity 1 and 200 kWh, losses 0 and 50 %", () => {
    const doc = defaultDoc();

    expect(addCar(doc, { name: "Malé", cap: "1", loss: "0" }, testContext()).ok).toBe(true);
    expect(addCar(doc, { name: "Velké", cap: "200", loss: "50" }, testContext()).ok).toBe(true);
  });
});

describe("editing a Car", () => {
  it("changes its name, capacity and losses in place", () => {
    const doc = defaultDoc();
    const id = doc.cars[0]!.id;

    const after = apply(editCar(doc, { id, name: "Kodiaq", cap: "82", loss: "8,5" }, testContext()));

    expect(after.cars).toEqual([{ id, name: "Kodiaq", cap: 82, loss: 8.5 }]);
  });

  it("may keep its own name, also in another case", () => {
    const doc = defaultDoc();
    const id = doc.cars[0]!.id;

    expect(apply(editCar(doc, { id, name: "MOJE AUTO", cap: "77", loss: "12" }, testContext())).cars[0]!.name).toBe(
      "MOJE AUTO",
    );
  });

  it("rejects the name of another Car, ignoring case", () => {
    const doc = apply(addCar(defaultDoc(), { name: "Zoe", cap: "52", loss: "10" }, testContext()));

    expect(editCar(doc, { id: doc.cars[0]!.id, name: "zoe", cap: "77", loss: "12" }, testContext())).toEqual({
      ok: false,
      error: "Auto s tímto názvem už existuje.",
    });
  });

  it("rejects out-of-range capacity like adding does", () => {
    const doc = defaultDoc();

    expect(editCar(doc, { id: doc.cars[0]!.id, name: "Moje auto", cap: "250", loss: "12" }, testContext())).toEqual({
      ok: false,
      error: "Kapacita musí být od 1 do 200 kWh.",
    });
  });

  it("never changes earlier Sessions; only new ones use the new capacity and losses (spec case 8)", () => {
    const start = apply(setPrice(defaultDoc(), { price: "4,03" }, testContext()));
    const carId = start.cars[0]!.id;
    const logged = apply(logSession(start, pctInput(carId), testContext()));

    const edited = apply(editCar(logged, { id: carId, name: "Moje auto", cap: "60", loss: "5" }, testContext()));

    expect(edited.sessions).toEqual(logged.sessions);
    expect(edited.sessions[0]).toMatchObject({ kwh: 51.74, cap: 77, loss: 12 });
    const next = apply(logSession(edited, pctInput(carId), testContext()));
    expect(next.sessions[1]).toMatchObject({ kwh: 37.8, cap: 60, loss: 5 }); // 60 % × 60 × 1,05
  });
});

describe("deleting a Car (spec case 17)", () => {
  function twoCars(): Doc {
    return apply(
      addCar(apply(setPrice(defaultDoc(), { price: "4,03" }, testContext())), { name: "Zoe", cap: "52", loss: "10" }, testContext()),
    );
  }

  it("removes an unused Car", () => {
    const doc = twoCars();
    const [mine, zoe] = doc.cars;

    expect(apply(deleteCar(doc, { id: zoe!.id }, testContext())).cars).toEqual([mine]);
  });

  it("refuses a Car used by any Session, saying by how many", () => {
    let doc = twoCars();
    const zoeId = doc.cars[1]!.id;
    doc = apply(logSession(doc, pctInput(zoeId), testContext()));
    doc = apply(logSession(doc, pctInput(zoeId), testContext()));

    expect(deleteCar(doc, { id: zoeId }, testContext())).toEqual({
      ok: false,
      error: "Nelze smazat: auto je použité u 2 nabíjení",
    });
  });

  it("refuses the last remaining Car", () => {
    const doc = twoCars();
    const left = apply(deleteCar(doc, { id: doc.cars[1]!.id }, testContext()));

    expect(deleteCar(left, { id: left.cars[0]!.id }, testContext())).toEqual({
      ok: false,
      error: "Nelze smazat poslední auto",
    });
  });
});

describe("Car usage on the Auta list", () => {
  it("counts each Car's Sessions and total kWh, and marks the Car of the last logged Session", () => {
    let doc = apply(setPrice(defaultDoc(), { price: "4,03" }, testContext()));
    doc = apply(addCar(doc, { name: "Zoe", cap: "52", loss: "10" }, testContext()));
    const [mine, zoe] = doc.cars.map((car) => car.id) as [string, string];
    const at = (hour: number) => testContext(new Date(2026, 10, 30, hour));
    doc = apply(logSession(doc, pctInput(mine), at(8))); // 51,74 kWh
    doc = apply(logSession(doc, { ...pctInput(mine), inputs: { mode: "kwh", kwh: "10,26" } }, at(10)));
    doc = apply(logSession(doc, pctInput(zoe), at(9))); // 60 % × 52 × 1,10 = 34,32 kWh

    expect(carUsage(doc, mine)).toEqual({ sessions: 2, kwh: 62 });
    expect(carUsage(doc, zoe)).toEqual({ sessions: 1, kwh: 34.32 });
    expect(lastUsedCarId(doc)).toBe(mine);
  });

  it("has no last used Car and zero usage while nothing is logged", () => {
    const doc = defaultDoc();

    expect(carUsage(doc, doc.cars[0]!.id)).toEqual({ sessions: 0, kwh: 0 });
    expect(lastUsedCarId(doc)).toBeNull();
  });
});

describe("rejecting invalid Car fields (spec case 17): nothing is added", () => {
  it.each([
    ["an empty name", "   ", "52", "10", "Zadejte název auta."],
    ["the name of an existing Car", "Moje auto", "52", "10", "Auto s tímto názvem už existuje."],
    ["an existing name in another case", "  MOJE AUTO ", "52", "10", "Auto s tímto názvem už existuje."],
    ["capacity below 1 kWh", "Zoe", "0,9", "10", "Kapacita musí být od 1 do 200 kWh."],
    ["capacity above 200 kWh", "Zoe", "200,1", "10", "Kapacita musí být od 1 do 200 kWh."],
    ["an empty capacity", "Zoe", "", "10", "Zadejte kapacitu baterie."],
    ["text as capacity", "Zoe", "hodně", "10", "Kapacita musí být číslo, např. 52,5."],
    ["negative losses", "Zoe", "52", "-1", "Ztráty musí být od 0 do 50 %."],
    ["losses above 50 %", "Zoe", "52", "50,5", "Ztráty musí být od 0 do 50 %."],
    ["empty losses", "Zoe", "52", "", "Zadejte ztráty při nabíjení."],
    ["text as losses", "Zoe", "52", "málo", "Ztráty musí být číslo, např. 12."],
  ])("rejects %s", (_case, name, cap, loss, error) => {
    expect(addCar(defaultDoc(), { name, cap, loss }, testContext())).toEqual({ ok: false, error });
  });
});
