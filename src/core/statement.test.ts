import { describe, expect, it } from "vitest";
import {
  emptyPublicDetails,
  loadDocument,
  logSession,
  saveHomeCharging,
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

/** The default document (Battery 77 kWh, 12 %) with the price set. */
function docWithPrice(price = "4,03"): Doc {
  const loaded = loadDocument(null, testContext());
  if (!loaded.ok) throw new Error("the default document always loads");
  return apply(saveHomeCharging(loaded.doc, { price, cap: "77", loss: "12" }, testContext()));
}

function log(doc: Doc, date: string, inputs: SessionInputs, note = "", ctx = testContext()): Doc {
  return apply(logSession(doc, { date, note, inputs }, ctx));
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
    expect(rows(csv)[0]).toBe("Datum;Druh;Způsob;Detail;kWh;Cena za kWh;Částka;Poznámka");
  });

  it("has one row per Home Session with Czech dates, decimal commas and the mode's Detail", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "pct", p1: "20", p2: "80" });
    doc = log(doc, "2026-11-05", { mode: "meter", start: "1250,5", end: "1268,9" });
    doc = log(doc, "2026-11-12", { mode: "kwh", kwh: "10" });

    expect(rows(statement(doc, "2026-11").csv).slice(1, 4)).toEqual([
      "05.11.2026;Doma;Elektroměr od–do;1250,5 → 1268,9;18,40;4,03;74,15;",
      "12.11.2026;Doma;Odečet;;10,00;4,03;40,30;",
      "30.11.2026;Doma;Procenta baterie;20 → 80 % · 77 kWh · ztráty 12 %;51,74;4,03;208,51;",
    ]);
  });

  it("writes a Public row without Způsob and Detail, with the effective price and the amount", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-10", { kind: "public", kwh: "51,74", amount: "494,95", details: emptyPublicDetails() }, "Ionity");
    doc = log(doc, "2026-11-11", { kind: "public", kwh: "20", amount: "0", details: emptyPublicDetails() });

    expect(rows(statement(doc, "2026-11").csv).slice(1, 3)).toEqual([
      "10.11.2026;Veřejně;;;51,74;9,57;494,95;Ionity",
      "11.11.2026;Veřejně;;;20,00;;0,00;",
    ]);
  });

  it("is the same with or without a Place on the Public Sessions (spec case 37)", () => {
    const month = (place: string): Doc => {
      let doc = log(docWithPrice("4,03"), "2026-11-05", { mode: "kwh", kwh: "10" });
      doc = log(doc, "2026-11-10", { kind: "public", kwh: "51,74", amount: "494,95", details: { ...emptyPublicDetails(), place } }, "Ionity");
      return log(doc, "2026-11-11", { kind: "public", kwh: "20", amount: "0", details: { ...emptyPublicDetails(), place } });
    };

    expect(statement(month("Humpolec, Shell u D1"), "2026-11")).toEqual(statement(month(""), "2026-11"));
  });

  it("is the same with or without a Rated power on the Public Sessions (spec case 37)", () => {
    const month = (power: string): Doc => {
      let doc = log(docWithPrice("4,03"), "2026-11-05", { mode: "kwh", kwh: "10" });
      doc = log(doc, "2026-11-10", { kind: "public", kwh: "51,74", amount: "494,95", details: { ...emptyPublicDetails(), power } }, "Ionity");
      return log(doc, "2026-11-11", { kind: "public", kwh: "20", amount: "0", details: { ...emptyPublicDetails(), power } });
    };

    expect(statement(month("150"), "2026-11")).toEqual(statement(month(""), "2026-11"));
  });

  it("is the same with or without an Operator on the Public Sessions (spec case 37)", () => {
    const month = (operator: string): Doc => {
      let doc = log(docWithPrice("4,03"), "2026-11-05", { mode: "kwh", kwh: "10" });
      doc = log(doc, "2026-11-10", { kind: "public", kwh: "51,74", amount: "494,95", details: { ...emptyPublicDetails(), operator } }, "Ionity");
      return log(doc, "2026-11-11", { kind: "public", kwh: "20", amount: "0", details: { ...emptyPublicDetails(), operator } });
    };

    expect(statement(month("Ionity"), "2026-11")).toEqual(statement(month(""), "2026-11"));
  });

  it("writes large numbers without a thousands separator", () => {
    const doc = log(docWithPrice("4"), "2026-11-01", { mode: "meter", start: "10000", end: "11234,5" });

    expect(rows(statement(doc, "2026-11").csv)[1]).toBe(
      "01.11.2026;Doma;Elektroměr od–do;10000 → 11234,5;1234,50;4,00;4938,00;",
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
  /** November 2026: 80,14 kWh, Month total 322,9642 Kč. */
  function november(): Doc {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "pct", p1: "20", p2: "80" });
    doc = log(doc, "2026-11-05", { mode: "meter", start: "1250,5", end: "1268,9" });
    doc = log(doc, "2026-11-12", { mode: "kwh", kwh: "10" });
    return doc;
  }

  it("follows the Sessions after an empty row: Doma, Veřejně and Celkem, 0,00 for a kind without Sessions", () => {
    const lines = rows(statement(november(), "2026-11").csv);

    expect(lines.slice(4)).toEqual(["", "Doma;;;;80,14;;322,96;", "Veřejně;;;;0,00;;0,00;", "Celkem;;;;80,14;;322,96;", ""]);
  });

  it("sums Home and Public separately and both together (spec case 23)", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-05", { mode: "kwh", kwh: "51,74" });
    doc = log(doc, "2026-11-20", { kind: "public", kwh: "38,4", amount: "364,80", details: emptyPublicDetails() });

    expect(rows(statement(doc, "2026-11").csv).slice(3)).toEqual([
      "",
      "Doma;;;;51,74;;208,51;",
      "Veřejně;;;;38,40;;364,80;",
      "Celkem;;;;90,14;;573,31;",
      "",
    ]);
  });

  it("is the same with and without a Duration", () => {
    const withDuration = (duration: string) =>
      statement(
        log(docWithPrice("4,03"), "2026-11-20", { kind: "public", kwh: "38,4", amount: "364,8", details: { ...emptyPublicDetails(), duration } }),
        "2026-11",
      );

    expect(withDuration("0:34:10")).toEqual(withDuration(""));
  });

  it("lists Doma at 0,00 in a Public-only month", () => {
    const doc = log(docWithPrice("4,03"), "2026-11-20", { kind: "public", kwh: "20", amount: "0", details: emptyPublicDetails() });

    expect(rows(statement(doc, "2026-11").csv).slice(2)).toEqual([
      "",
      "Doma;;;;0,00;;0,00;",
      "Veřejně;;;;20,00;;0,00;",
      "Celkem;;;;20,00;;0,00;",
      "",
    ]);
  });
});

describe("Sharing the Statement", () => {
  it("names the file after the month and sums up Home, Public and both in the share text (spec case 24)", () => {
    let doc = docWithPrice("4,03");
    doc = log(doc, "2026-11-30", { mode: "kwh", kwh: "50" });
    doc = log(doc, "2026-11-05", { mode: "kwh", kwh: "30" });
    doc = log(doc, "2026-11-12", { kind: "public", kwh: "38,4", amount: "364,80", details: emptyPublicDetails() });

    const { fileName, shareText } = statement(doc, "2026-11");

    expect(fileName).toBe("vyuctovani-2026-11.csv");
    // 80 kWh × 4,03 = 322,40 Kč
    expect(shareText).toBe(
      "Nabíjení listopad 2026: doma 80,00 kWh · 322,40 Kč, veřejně 38,40 kWh · 364,80 Kč, celkem 118,40 kWh · 687,20 Kč",
    );
  });

  it("shares 0,00 for a kind without Sessions", () => {
    const doc = log(docWithPrice("4,03"), "2026-11-30", { mode: "kwh", kwh: "10" });

    expect(statement(doc, "2026-11").shareText).toBe(
      "Nabíjení listopad 2026: doma 10,00 kWh · 40,30 Kč, veřejně 0,00 kWh · 0,00 Kč, celkem 10,00 kWh · 40,30 Kč",
    );
  });
});
