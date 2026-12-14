import { describe, expect, it } from "vitest";
import {
  loadDocument,
  logSession,
  markPaid,
  serializeDocument,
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

/** `doc` as if restored from a Backup that also holds `payments`. */
function withPayments(doc: Doc, payments: Doc["payments"]): Doc {
  const raw = { ...JSON.parse(serializeDocument(doc)), payments };
  const loaded = loadDocument(JSON.stringify(raw), testContext());
  if (!loaded.ok) throw new Error(`document rejected: ${loaded.message}`);
  return loaded.doc;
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

  it("writes large numbers without a thousands separator", () => {
    const doc = log(docWithPrice("4"), "2026-11-01", { mode: "meter", start: "10000", end: "11234,5" });

    expect(rows(statement(doc, "2026-11").csv)[1]).toBe(
      "01.11.2026;Moje auto;Elektroměr od–do;10000 → 11234,5;1234,50;4,00;4938,00;",
    );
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

describe("Statement summary", () => {
  /** November 2026: 80,14 kWh, Σ 322,9642 Kč → Month total 323 Kč. */
  function november(): Doc {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "pct", p1: "20", p2: "80" });
    doc = log(doc, "2026-11-05", { mode: "meter", start: "1250,5", end: "1268,9" });
    doc = log(doc, "2026-11-12", { mode: "kwh", kwh: "10" });
    return doc;
  }

  it("follows the Sessions after an empty row: Celkem and K úhradě", () => {
    const lines = rows(statement(november(), "2026-11").csv);

    expect(lines.slice(4)).toEqual(["", "Celkem;;;;80,14;;322,96;", "K úhradě;;;;;;323;", ""]);
  });

  it("adds Zaplaceno dne and Rozdíl when the month has a Payment", () => {
    let doc = apply(markPaid(november(), { month: "2026-11", date: "2026-12-01" }, testContext()));
    doc = log(doc, "2026-11-20", { mode: "kwh", kwh: "1" });

    const lines = rows(statement(doc, "2026-11").csv);

    expect(lines.slice(5)).toEqual([
      "",
      "Celkem;;;;81,14;;326,99;",
      "K úhradě;;;;;;327;",
      "Zaplaceno dne;01.12.2026;;;;;323;",
      "Rozdíl;;;;;;4;",
      "",
    ]);
  });

  it("shows an overpaid month as a negative Rozdíl", () => {
    const doc = withPayments(november(), [{ month: "2026-11", date: "2026-12-01", amount: 330 }]);

    expect(rows(statement(doc, "2026-11").csv).at(-2)).toBe("Rozdíl;;;;;;-7;");
  });
});

describe("Sharing the Statement", () => {
  it("names the file after the month and sums up kWh and the Month total in the share text", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "kwh", kwh: "100" });
    doc = log(doc, "2026-11-05", { mode: "kwh", kwh: "23,45" });

    const { fileName, shareText } = statement(doc, "2026-11");

    expect(fileName).toBe("vyuctovani-2026-11.csv");
    // 123,45 kWh × 4,03 = 497,5035 Kč → 498 Kč
    expect(shareText).toBe("Nabíjení listopad 2026: 123,45 kWh, 498 Kč");
  });
});
