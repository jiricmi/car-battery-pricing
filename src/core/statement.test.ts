import { describe, expect, it } from "vitest";
import {
  loadDocument,
  logSession,
  setPrice,
  statement,
  type CommandContext,
  type CommandResult,
  type Doc,
  type SessionInputs,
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

/** The default document ("Moje auto", 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return apply(setPrice(loaded.doc, { price }, testContext()));
}

function log(doc: Doc, date: string, inputs: SessionInputs, note = "", ctx = testContext()): Doc {
  return apply(logSession(doc, { date, carId: doc.cars[0]!.id, note, inputs }, ctx));
}

/** The CSV without its BOM, split into rows. */
function rows(csv: string): string[] {
  return csv.replace(/^﻿/, "").split("\r\n");
}

describe("Statement CSV", () => {
  it("is UTF-8 text with a BOM, CRLF line endings and the header first", () => {
    const doc = log(docWithPrice(), "2026-11-30", { mode: "kwh", kwh: "10" });

    const { csv } = statement(doc, "2026-11");

    expect(csv.startsWith("﻿Datum;")).toBe(true);
    expect(csv.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(rows(csv)[0]).toBe("Datum;Auto;Způsob;Detail;kWh;Cena za kWh;Částka;Poznámka");
  });

  it("has one row per Session with Czech dates, decimal commas and the mode's Detail", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "pct", p1: "20", p2: "80" });
    doc = log(doc, "2026-11-05", { mode: "meter", start: "1250,5", end: "1268,9" });
    doc = log(doc, "2026-11-12", { mode: "kwh", kwh: "10" });

    expect(rows(statement(doc, "2026-11").csv).slice(1, 4)).toEqual([
      "05.11.2026;Moje auto;Elektroměr od–do;1250,5 → 1268,9;18,40;4,03;74,15;",
      "12.11.2026;Moje auto;Odečet;;10,00;4,03;40,30;",
      "30.11.2026;Moje auto;Procenta baterie;20 → 80 % · 77 kWh · ztráty 12 %;51,74;4,03;208,51;",
    ]);
  });

  it("orders Sessions on the same day by when they were logged", () => {
    let doc = docWithPrice("4");
    doc = log(doc, "2026-11-10", { mode: "kwh", kwh: "2" }, "", testContext(new Date(2026, 11, 2)));
    doc = log(doc, "2026-11-10", { mode: "kwh", kwh: "1" }, "", testContext(new Date(2026, 11, 1)));

    expect(rows(statement(doc, "2026-11").csv).slice(1, 3).map((row) => row.split(";")[4])).toEqual([
      "1,00",
      "2,00",
    ]);
  });

  it("quotes a note containing a separator, a quote or a line break", () => {
    let doc = docWithPrice("4");
    doc = log(doc, "2026-11-01", { mode: "kwh", kwh: "1" }, "doma; garáž");
    doc = log(doc, "2026-11-02", { mode: "kwh", kwh: "1" }, 'u "Nováků"');
    doc = log(doc, "2026-11-03", { mode: "kwh", kwh: "1" }, "první\nřádek");
    doc = log(doc, "2026-11-04", { mode: "kwh", kwh: "1" }, "obyčejná");

    const csv = statement(doc, "2026-11").csv;

    expect(csv).toContain(';4,00;"doma; garáž"\r\n');
    expect(csv).toContain(';4,00;"u ""Nováků"""\r\n');
    expect(csv).toContain(';4,00;"první\nřádek"\r\n');
    expect(csv).toContain(";4,00;obyčejná\r\n");
  });
});
