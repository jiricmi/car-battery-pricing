import { describe, expect, it } from "vitest";
import {
  emptyPublicDetails,
  loadDocument,
  logSession,
  readReceipt,
  type CommandContext,
  type Doc,
  type ReceiptField,
  type ReceiptText,
} from "./index.ts";
import * as sample from "./receipt/receipt-fixtures.ts";
import { placed, placedPage, plain } from "./receipt/receipt-fixtures.ts";

const NOW = new Date(2026, 11, 23, 12, 0);

/** A document with a Public Session at each of the Places. */
function docWithPlaces(...places: string[]): Doc {
  const ctx = (index: number): CommandContext => ({ now: new Date(2026, 11, 1, 12, index), newId: () => `id-${index}` });
  const loaded = loadDocument(null, ctx(0));
  if (!loaded.ok) throw new Error("the default document always loads");
  return places.reduce((doc, place, index) => {
    const details = { ...emptyPublicDetails(), place };
    const inputs = { kind: "public", kwh: "20", amount: "100", details } as const;
    const logged = logSession(doc, { date: "2026-11-01", note: "", inputs }, ctx(index));
    if (!logged.ok) throw new Error(logged.error);
    return logged.doc;
  }, loaded.doc);
}

/** The fields read, each its value or `{ reason }`. */
function read(receipt: ReceiptText, places: string[] = []): Record<ReceiptField, unknown> {
  const reading = readReceipt(docWithPlaces(...places), receipt, NOW);
  if (reading.outcome !== "read") throw new Error(`outcome: ${reading.outcome}`);
  const { date, publicKwh, duration, amount, place, operator, power } = reading.fields;
  const flat = (found: { value: unknown } | { value: null; reason: string }): unknown =>
    "reason" in found ? { reason: found.reason } : found.value;
  return {
    date: flat(date),
    publicKwh: flat(publicKwh),
    duration: flat(duration),
    amount: flat(amount),
    place: flat(place),
    operator: flat(operator),
    power: flat(power),
  };
}

/** Reads lines under each other, after a date and kWh that make it a Receipt. */
const readWith = (lines: string, places?: string[]) => read(plain(`Start 05.12.2026\nEnergie 30,00 kWh\n\n\n${lines}`), places);

const missing = { reason: "missing" };
const unclear = { reason: "unclear" };

describe("Reading a Receipt: samples (spec case 42)", () => {
  it.each([
    ["PRE app", sample.PRE_APP, { publicKwh: 19.24, duration: 9370, amount: missing, date: "2026-12-21", operator: "PRE", place: "Zelený park", power: 22 }],
    ["E.ON app", sample.EON_APP, { publicKwh: 40.95, duration: missing, amount: 409.47, date: "2026-12-21", operator: "E.ON", place: "E.ON Kaufland Horní Lhota nad Lužnicí", power: missing }],
    ["FordPass", sample.FORDPASS, { publicKwh: 41, duration: 3000, amount: missing, date: "2026-12-21", operator: "E.ON", place: "E.ON Drive Horní Lhota", power: missing }],
    ["unknown station name", sample.UNKNOWN_STATION, { publicKwh: 12, duration: missing, amount: missing, date: "2026-12-19", operator: missing, place: missing, power: missing }],
    ["invoice table", sample.INVOICE_TABLE, { publicKwh: 21.437, duration: 6900, amount: 248.59, date: "2026-12-08", operator: "PRE", place: missing, power: missing }],
    ["VAT invoice", sample.VAT_INVOICE, { publicKwh: 12.35, duration: missing, amount: 97.56, date: "2026-12-12", operator: missing, place: "Praha, Ukázková", power: 22 }],
    ["card hold past midnight", sample.CARD_HOLD, { publicKwh: 44.1, duration: 35100, amount: 457.27, date: "2026-12-03", operator: missing, place: missing, power: missing }],
    ["English app", sample.ENGLISH_APP, { publicKwh: 51.74, duration: 3720, amount: 494.95, date: "2026-12-14", operator: missing, place: missing, power: missing }],
    ["free charging", sample.FREE_CHARGING, { publicKwh: 20, duration: missing, amount: 0, date: "2026-11-08", operator: missing, place: missing, power: missing }],
    ["charger display", sample.CHARGER_DISPLAY, { publicKwh: 27.65, duration: missing, amount: missing, date: missing, operator: missing, place: missing, power: missing }],
    ["euros", sample.PAID_IN_EUROS, { publicKwh: 31.2, duration: missing, amount: { reason: "otherCurrency" }, date: "2026-12-05", operator: "EnBW", place: missing, power: missing }],
  ])("%s", (_name, receipt, expected) => {
    expect(read(receipt)).toEqual(expected);
  });
});

describe("Reading a Receipt: outcomes (spec cases 42, 51)", () => {
  const outcome = (receipt: ReceiptText) => readReceipt(docWithPlaces(), receipt, NOW).outcome;

  it("reads nothing from several Sessions", () => {
    expect(outcome(sample.SEVERAL_SESSIONS)).toBe("several");
  });

  it("finds the rows of several Sessions in columns and across pages", () => {
    expect(
      outcome(placed(["02.12.2026", 20, 10], ["05.12.2026", 20, 40], ["12,40 kWh", 300, 11], ["30,02 kWh", 300, 41])),
    ).toBe("several");
    const session = placedPage(["02.12.2026 12,40 kWh", 20, 10]);
    expect(outcome({ pages: [session, placedPage(["05.12.2026 30,02 kWh", 20, 10])] })).toBe("several");
  });

  it("finds several Sessions listed without the year", () => {
    expect(outcome(plain("02.11. 12,40 kWh\n15.11. 30,02 kWh\nCelkem 42,42 kWh"))).toBe("several");
  });

  it("recognises nothing without a kWh, amount or date; an Operator and Place alone aren't enough", () => {
    expect(outcome({ pages: [] })).toBe("nothing");
    expect(outcome(plain("Stanice: Zelený park\nCZ*PRE*E1234*1\nTyp 2 AC 22 kW"))).toBe("nothing");
  });

  it("recognises a Receipt by the kWh, the amount or the date alone", () => {
    expect(outcome(plain("Energie 12,40 kWh"))).toBe("read");
    expect(outcome(plain("Celkem 0,00 Kč"))).toBe("read");
    expect(outcome(plain("Start 05.12.2026"))).toBe("read");
  });
});

describe("Reading a Receipt: labels by position (spec case 43)", () => {
  it("pairs labels and values by row when all labels come first", () => {
    const receipt = placed(
      ["Datum vystavení", 20, 10],
      ["Začátek", 20, 40],
      ["Blokace", 20, 70],
      ["Celkem", 20, 100],
      ["Energie", 20, 130],
      ["Kapacita baterie", 20, 160],
      ["15.12.2026", 300, 12],
      ["12.12.2026", 300, 42],
      ["500,00 Kč", 300, 71],
      ["120,50 Kč", 300, 99],
      ["15,20 kWh", 300, 131],
      ["77 kWh", 300, 161],
    );
    expect(read(receipt)).toMatchObject({ date: "2026-12-12", amount: 120.5, publicKwh: 15.2 });
  });

  it("takes the text right above when there is nothing to the left", () => {
    const receipt = placed(["Zaplaceno", 20, 10], ["Blokace", 300, 10], ["120,50 Kč", 20, 32], ["150,00 Kč", 300, 60]);
    expect(read(receipt)).toMatchObject({ amount: 120.5 });
  });

  it("never pairs a label with a value on another page", () => {
    const labels = placedPage(["Kapacita baterie", 20, 10], ["Celkem", 20, 40]);
    const values = placedPage(["15,20 kWh", 300, 10], ["120,50 Kč", 300, 40]);
    expect(read({ pages: [labels, values] })).toMatchObject({ publicKwh: 15.2, amount: 120.5 });
  });

  it("allows one wrong letter in longer keywords", () => {
    expect(readWith("Zap1aceno 120,50 Kč\nB1okace 300,00 Kč")).toMatchObject({ amount: 120.5 });
  });
});

describe("Reading a Receipt: kWh (spec case 44)", () => {
  const kwh = (lines: string) => read(plain(`Start 05.12.2026\n${lines}`)).publicKwh;

  it.each([
    ["41 kWh", 41],
    ["19,24 KWh", 19.24],
    ["18,9610 kWh", 18.961],
    ["12 350 Wh", 12.35],
    ["Energie (kWh): 12,35", 12.35],
    ["27.6SkWh", 27.65],
    ["1O,5 kWh", 10.5],
    ["18,9610 kWh\n18,96 kWh", 18.961],
  ])("%s", (lines, expected) => {
    expect(kwh(lines)).toBe(expected);
  });

  it.each(["3096 kWh", "30 96 kWh", "40, 95 kWh", "18,96 10 kWh", "3 096 kWh"])("%s lost its decimal point", (line) => {
    expect(kwh(line)).toEqual({ reason: "unreadable" });
  });

  it("joins a number and its unit read as two lines", () => {
    expect(read(placed(["Start 05.12.2026", 20, 10], ["41", 20, 60, 26], ["kWh", 52, 66, 18]))).toMatchObject({ publicKwh: 41 });
    expect(read(placed(["Start 05.12.2026", 20, 10], ["30", 20, 60], ["96 kWh", 42, 60]))).toMatchObject({ publicKwh: { reason: "unreadable" } });
  });

  it("is never an average or peak kW, nor a price per kWh", () => {
    expect(kwh("Průměrný výkon 48 kW\nŠpičkový výkon 74 kW")).toEqual(missing);
    expect(kwh("Cena 7,90 Kč/kWh\nCena za 1 kWh 7,90 Kč\nCena za kWh: 7,90\nTarif kWh: 7,90\n0,35 €/kWh")).toEqual(missing);
  });

  it("is never a car's consumption", () => {
    expect(kwh("41 kWh\nPřidaná energie\nSpotřeba 18,5 kWh/100 km")).toBe(41);
    expect(kwh("Energie 41 kWh\nSpotřeba 18,5 kWh / 100 km")).toBe(41);
    expect(kwh("Energie 41 kWh\nSpotřeba 18,5 kWh na 100 km")).toBe(41);
    expect(kwh("Energie 41 kWh\nPrůměrná spotřeba 18,5 kWh")).toBe(41);
    expect(kwh("Spotřeba 18,5 kWh/100 km")).toEqual(missing);
    expect(kwh("Energie 4,00 kWh / 39,60 Kč")).toBe(4);
  });

  it("stays empty when a better labelled value lost its decimal point", () => {
    expect(kwh("Enyaq 77 kWh\nEnergie 3096 kWh")).toEqual({ reason: "unreadable" });
    expect(kwh("Enyaq 77 kWh\nEnergie 30 96 kWh")).toEqual({ reason: "unreadable" });
    expect(kwh("Enyaq 77 kWh\nEnergie (kWh): 3096")).toEqual({ reason: "unreadable" });
    expect(kwh("Enyaq 77 kWh\n3096 kWh")).toEqual({ reason: "unreadable" });
    expect(kwh("Energie 3096 kWh\n30,96 kWh")).toBe(30.96);
    expect(kwh("Energie 30,96 kWh\nStav elektroměru 12345 kWh")).toBe(30.96);
  });

  it("stays empty when values with equal evidence differ", () => {
    expect(kwh("Energie 12,40 kWh\nEnergie 15,20 kWh")).toEqual(unclear);
  });
});

describe("Reading a Receipt: amount", () => {
  it.each([
    ["Celkem 409,47 Kč", 409.47],
    ["Celkem 409,47 K¢", 409.47],
    ["Celkem 409,47 Kc", 409.47],
    ["Celkem Kč 409,47", 409.47],
    ["Celkem 1 042,73 Kč", 1042.73],
    ["Celkem 1.042,73 Kč", 1042.73],
    ["409,- Kč", 409],
    ["Základ 100,00 Kč\n21,00 Kč\n121,00 Kč", 121],
    ["Celkem bez DPH 200,00 Kč\nCelkem DPH 42,00 Kč\nCelkem s DPH 242,00 Kč", 242],
  ])("%s", (lines, expected) => {
    expect(readWith(lines).amount).toBe(expected);
  });

  it("isn't the hold even when it equals the released and charged amounts together", () => {
    expect(readWith("Blokace 500,00 Kč\nUvolněno 200,00 Kč\n300,00 Kč").amount).toBe(300);
  });

  it("isn't a VAT line, a hold or a bare number", () => {
    expect(readWith("DPH 21 % 42,00 Kč").amount).toEqual(missing);
    expect(readWith("Celkem DPH 42,00 Kč").amount).toEqual(missing);
    expect(readWith("Blokace 500,00 Kč").amount).toEqual(missing);
    expect(readWith("Celkem 242,00").amount).toEqual(missing);
  });

  it("takes the pair that fits the price per kWh", () => {
    expect(readWith("Cena 8,00 Kč/kWh\nČástka 240,00 Kč\nČástka 290,00 Kč").amount).toBe(240);
  });

  it("prefers an amount at a usual price per kWh", () => {
    expect(readWith("240,00 Kč\n5,00 Kč").amount).toBe(240);
  });

  it("is never an amount at an impossible price per kWh", () => {
    const amount = (lines: string) => read(plain(`Start 05.12.2026\n${lines}`)).amount;
    const unreadable = { reason: "unreadable" };
    expect(amount("Celková částka 40947 CZK\nNabitá energie 40,95 kWh")).toEqual(unreadable);
    expect(amount("Celkem 9,47 Kč\nEnergie 40,95 kWh")).toEqual(unreadable);
    expect(amount("Celkem 40947 Kč\nParkování 90,00 Kč\nEnergie 40,95 kWh")).toEqual(unreadable);
    expect(amount("40947 Kč\n90,00 Kč\nEnergie 40,95 kWh")).toEqual(unreadable);
    expect(amount("Celkem 40947 Kč\nCena 409,47 Kč\nEnergie 40,95 kWh")).toBe(409.47);
    expect(amount("Celkem 40947 Kč")).toEqual(unreadable);
    expect(amount("Celkem 409,47 Kč\nBlokace 5000,00 Kč\nEnergie 40,95 kWh")).toBe(409.47);
    expect(amount("Celkem 0,00 Kč\nEnergie 40,95 kWh")).toBe(0);
  });

  it("may be at an unusual price per kWh unless the Receipt shows another one", () => {
    expect(readWith("Celkem 1 050,00 Kč").amount).toBe(1050);
    expect(readWith("Celkem 45,00 Kč").amount).toBe(45);
    expect(readWith("Cena 10,00 Kč/kWh\nCelkem 1 050,00 Kč").amount).toEqual({ reason: "unreadable" });
  });

  it("is never the price per kWh", () => {
    const amount = (lines: string) => read(plain(`Energie 4,00 kWh\n${lines}`)).amount;
    expect(amount("Cena/kWh 9,90 Kč")).toEqual(missing);
    expect(amount("Cena / 1 kWh: 9,90 Kč")).toEqual(missing);
    expect(amount("Cena (Kč/kWh)\n9,90 Kč")).toEqual(missing);
    expect(amount("Cena za 1 kWh\n9,90 Kč")).toEqual(missing);
    expect(amount("Cena kWh 9,90 Kč")).toEqual(missing);
    expect(amount("1 kWh = 9,90 Kč")).toEqual(missing);
    expect(amount("Sazba 9,90 Kč")).toEqual(missing);
    expect(amount("Paušál 99,00 Kč/měsíc")).toEqual(missing);
    expect(amount("Cena 9,90 Kč s DPH/kWh\nCena 39,60 Kč")).toBe(39.6);
    expect(amount("Cena 9,90 Kč (vč. DPH) / kWh\nCena 39,60 Kč")).toBe(39.6);
    expect(amount("Cena 9,90 Kč kWh\nCena 39,60 Kč")).toBe(39.6);
    expect(amount("Cena Kč/kWh 9,90 Celkem 39,60 Kč")).toBe(39.6);
    expect(amount("4,00 kWh x 9,90 Kč/kWh 39,60 Kč")).toBe(39.6);
    expect(read(placed(["Energie 4,00 kWh", 20, 10], ["Cena (Kč/kWh)", 20, 40], ["9,90 Kč", 300, 40])).amount).toEqual(missing);
    expect(read(placed(["Energie 4,00 kWh", 20, 10], ["Cena", 20, 40], ["9,90 Kč", 300, 40], ["/kWh", 362, 40])).amount).toEqual(missing);
    expect(read(placed(["Energie 4,00 kWh", 20, 10], ["Cena/kWh 9,90 Kč", 20, 40], ["39,60 Kč", 300, 40])).amount).toBe(39.6);
  });

  it("stays empty when amounts with equal evidence differ", () => {
    expect(readWith("Celkem 240,00 Kč\nCelkem 290,00 Kč").amount).toEqual(unclear);
  });

  it("isn't converted from another currency, nor replaced by a small one in Kč", () => {
    expect(readWith("Celkem 18,41 EUR").amount).toEqual({ reason: "otherCurrency" });
    expect(readWith("Celkem 25,- €").amount).toEqual({ reason: "otherCurrency" });
    expect(readWith("Celkem 18,41 €\nParkování 90,00 Kč").amount).toEqual({ reason: "otherCurrency" });
  });
});

describe("Reading a Receipt: date (spec case 45)", () => {
  const date = (lines: string) => read(plain(`${lines}\nEnergie 30,00 kWh`)).date;

  it.each([
    "21.12.2026",
    "21. 12. 2026",
    "21.12.26",
    "2026-12-21",
    "2026/12/21 10:46:04",
    "21/12/2026",
    "pondělí, 21.12.2026, 11:45",
    "prosince 21, 2026",
    "21. prosince 2026",
    "prosinec 21, 2026",
    "Dec 21, 2026",
    "21 December 2026",
    "pros1nce 21, 2026",
  ])("%s", (text) => {
    expect(date(text)).toBe("2026-12-21");
  });

  it("tells červen and červenec apart", () => {
    expect(date("3. června 2026")).toBe("2026-06-03");
    expect(date("3. července 2026")).toBe("2026-07-03");
  });

  it("ignores a date in the future, and says so when there is no other", () => {
    expect(date("Start 24.12.2026")).toEqual({ reason: "future" });
    expect(date("Start 24.12.2026\n20.12.2026")).toBe("2026-12-20");
    expect(date("Start 23.12.2026")).toBe("2026-12-23");
  });

  it.each([
    "Start 21.12. 11.45",
    "Start 21. 12. 11.45",
    "Start 21.12. 11 h",
    "21.12. 19,24 kWh",
    "21. 12. 19 kWh",
    "21.12. 1924 kWh",
    "21.12. 1145",
    "21. 12. 20 Kč",
    "Doba 02.10.26",
  ])("%s: a time or a number isn't a year", (text) => {
    expect(date(text)).toEqual(missing);
  });

  it("reads a date with the time right after it", () => {
    expect(date("21.12.2026,11:45")).toBe("2026-12-21");
    expect(date("21. 12. 26 11.45")).toBe("2026-12-21");
    expect(date("21.12.2026 19,24 kWh")).toBe("2026-12-21");
  });

  it("is never the due date, but a lone issue date is taken", () => {
    expect(date("Datum splatnosti: 10.12.2026")).toEqual(missing);
    expect(date("Splatné do 10.12.2026")).toEqual(missing);
    expect(date("Uhraďte do 10.12.2026")).toEqual(missing);
    expect(date("Payment due 10.12.2026")).toEqual(missing);
    expect(date("Datum splatnosti: 24.12.2026")).toEqual(missing);
    expect(date("Datum vystavení: 09.12.2026")).toBe("2026-12-09");
    expect(date("Datum vystavení: 09.12.2026\nDatum splatnosti: 21.12.2026")).toBe("2026-12-09");
  });

  it("isn't an impossible day", () => {
    expect(date("31.11.2026")).toEqual(missing);
  });

  it("takes the start before the end, issue and due dates", () => {
    expect(date("Datum vystavení: 15.12.2026\nDatum splatnosti: 22.12.2026\nZačátek: 08.12.2026\nKonec: 09.12.2026")).toBe("2026-12-08");
  });

  it("reads the label next to a date with a weekday or a month name", () => {
    expect(
      read(
        placed(
          ["Konec", 20, 10],
          ["Začátek", 20, 40],
          ["Vystaveno", 20, 70],
          ["úterý, 15.12.2026, 01:05", 200, 10],
          ["pondělí, 14.12.2026, 23:05", 200, 40],
          ["prosince 20, 2026", 200, 70],
        ),
      ).date,
    ).toBe("2026-12-14");
  });

  it("takes the earlier of two neighbouring days and nothing when they're further apart", () => {
    expect(date("04.12.2026 06:55\n03.12.2026 21:10")).toBe("2026-12-03");
    expect(date("05.12.2026\n03.12.2026")).toEqual(unclear);
  });
});

describe("Reading a Receipt: EVSE ID (spec case 46)", () => {
  it.each([
    ["CZ*PRE*E123456*1", "PRE"],
    ["CZ•PRE•E123456", "PRE"],
    ["CZ+PRE+E123456", "PRE"],
    ['CZ"PRE"E123456', "PRE"],
    ["CZ PRE E123456", "PRE"],
    ["CZPREE123456", "PRE"],
    ["cz*pre*e123456", "PRE"],
    ["C2*UFC*E30000", "E.ON"],
    ["CZ*I0Y*E30000", "Ionity"],
    ["ID stanice: CZ*777*E30000", "Chargee"],
    ["PL*7R5*E30000", "GreenWay"],
  ])("%s", (line, operator) => {
    expect(readWith(line).operator).toBe(operator);
  });

  it("leaves the Operator empty for an unknown ID and for two different ones", () => {
    expect(readWith("CZ*XYZ*E123456").operator).toEqual(missing);
    expect(readWith("CZ*PRE*E123456\nCZ*CEZ*E123456").operator).toEqual(unclear);
  });

  it.each(["CZ*PRE*E240137+2 194,31 Kč", "CZ*PRE*E240137 +2 194,31 Kč", 'CZ*PRE*E240137"2 194,31 Kč', "CZ*XYZ*E240137*2 194,31 Kč"])(
    "%s: the ID's digits don't join the amount",
    (line) => {
      expect(readWith(line).amount).toBe(194.31);
    },
  );

  it("reads no amount when the ID's last digit can't be told apart from it", () => {
    expect(readWith("CZ*PRE*E240137 2 194,31 Kč").amount).toEqual(missing);
  });
});

describe("Reading a Receipt: Operator from the station name (spec case 47)", () => {
  it("only at its start", () => {
    expect(readWith("Stanice: Shell Humpolec").operator).toBe("Shell");
    expect(readWith("Stanice: EON Kaufland Lhota").operator).toBe("E.ON");
    expect(readWith("Stanice: Humpolec, Shell u D1")).toMatchObject({ operator: missing, place: "Humpolec, Shell u D1" });
    expect(readWith("Stanice: Shellova ulice")).toMatchObject({ operator: missing, place: "Shellova ulice" });
  });

  it("is outweighed by the EVSE ID", () => {
    expect(readWith("Stanice: Shell Humpolec\nCZ*PRE*E123456").operator).toBe("PRE");
  });

  it("is never the app's or a company's name", () => {
    expect(readWith("FordPass")).toMatchObject({ operator: missing, place: missing });
    expect(readWith("E.ON Drive")).toMatchObject({ operator: missing, place: missing });
    expect(readWith("Tesla Model 3")).toMatchObject({ operator: missing, place: missing });
    expect(readWith("PRE Ukázková, a. s.")).toMatchObject({ operator: missing, place: missing });
  });
});

describe("Reading a Receipt: Place (spec case 48)", () => {
  it("is a line equal to an earlier Place, in the earlier spelling", () => {
    expect(readWith("Stanice: Vymyšlená\nzeleny  PARK", ["Zelený park"]).place).toBe("Zelený park");
    expect(readWith("9 Zelený park", ["Zelený park"]).place).toBe("Zelený park");
  });

  it("is the text next to a station label", () => {
    expect(readWith("Stanice: Zelený park\nE.ON Horní Lhota").place).toBe("Zelený park");
    expect(readWith("Název stanice Zelený park").place).toBe("Zelený park");
    expect(readWith("Lokalita\nZelený park").place).toBe("Zelený park");
    expect(readWith("Stanice: zelený PARK Lhota", ["Zelený park Lhota"]).place).toBe("Zelený park Lhota");
  });

  it("is on the label's right, not the next label below it", () => {
    const row = (value: string) => read(placed(["Stanice", 20, 10], ["Parkoviště", 20, 36], ["Start 05.12.2026", 20, 200], [value, 200, 10])).place;
    expect(row("Zelený park")).toBe("Zelený park");
    expect(row("CZ*XYZ*E123456")).toEqual(missing);
  });

  it("is a line starting with a built-in Operator name", () => {
    expect(readWith("Lidl Horní Lhota").place).toBe("Lidl Horní Lhota");
  });

  it("is the line just above the EVSE ID, known or not", () => {
    expect(readWith("Zelený park\nCZ*PRE*E123456").place).toBe("Zelený park");
    expect(readWith("Zelený park\nCZ*XYZ*E123456").place).toBe("Zelený park");
    expect(readWith("Stanice\nCZ*PRE*E123456").place).toEqual(missing);
    expect(readWith("Zelený park\n\n\n\nCZ*PRE*E123456").place).toEqual(missing);
  });

  it("joins a name wrapped onto the next lines and drops a misread icon", () => {
    const above = (...lines: string[]) =>
      read(
        placed(
          ["Start 05.12.2026", 20, 10],
          ...lines.map((line, index) => [line, 20, 90 + index * 24, 20] as const),
          ["CZ*PRE*E123456", 20, 94 + lines.length * 24],
        ),
      ).place;
    expect(above("Obchodní centrum", "Sever nad", "9 Lužnicí")).toBe("Obchodní centrum Sever nad Lužnicí");
    expect(above("© Retail Park", "Lhota")).toBe("Retail Park Lhota");
    expect(above("U Dálnice")).toBe("U Dálnice");
  });

  it("isn't the label above the EVSE ID", () => {
    for (const label of ["EVSE ID", "Číslo nabíječky", "ID nabíjecího bodu", "Kód stanice", "Charger ID", "Nabíječka", "Číslo stojanu", "Česká republika", "Shell Recharge"])
      expect(readWith(`${label}\nCZ*XYZ*E123456`), label).toMatchObject({ place: missing, operator: missing });
    expect(readWith("Nabíječka U Lípy\nCZ*XYZ*E123456").place).toBe("Nabíječka U Lípy");
  });

  it("isn't what follows another label that only starts like a station's", () => {
    for (const line of [
      "Místo plnění: Česká republika",
      "Místo plnění Česká republika",
      "MÍSTO PLNĚNÍ ČESKÁ REPUBLIKA",
      "Místo vystavení: Praha",
      "Místo: Česká republika",
      "Station ID: ABCD1",
      "Station ID ABCD1",
      "Stanice: ABCD1",
      "Stanice číslo 5 Praha",
      "Station address: Vzorov 1",
    ])
      expect(readWith(line), line).toMatchObject({ place: missing, operator: missing });
    expect(read(placed(["Energie 30,00 kWh", 20, 10], ["Místo plnění", 20, 60], ["Vzorov", 300, 60])).place).toEqual(missing);
    expect(readWith("Místo plnění: Česká republika\nStanice: Zelený park").place).toBe("Zelený park");
  });

  it("isn't a company, a card or an English word like an Operator's name", () => {
    for (const line of [
      "Lidl Česká republika v.o.s.",
      "Lidl Česká republika",
      "Shell Czech Republic",
      "Shell Card",
      "Shell Fleet Card",
      "Pre-authorization",
      "PRE-AUTHORIZATION",
      "Pre authorisation hold",
      "Pre-paid balance",
      "MOL Move",
      "shell.cz",
    ])
      expect(readWith(line), line).toMatchObject({ place: missing, operator: missing });
    expect(readWith("Lidl Česká Lípa")).toMatchObject({ place: "Lidl Česká Lípa", operator: "Lidl" });
    expect(readWith("PRE Vzorov")).toMatchObject({ place: "PRE Vzorov", operator: "PRE" });
  });

  it("stays empty when nothing marks the station or two lines could be it", () => {
    expect(readWith("Zelený park").place).toEqual(missing);
    expect(readWith("Lidl Horní Lhota\nShell Humpolec").place).toEqual(missing);
  });
});

describe("Reading a Receipt: Rated power (spec case 44)", () => {
  it.each([
    ["Typ 2 · AC · 22 kW", 22],
    ["CCS 150 kW", 150],
    ["Výkon stanice: 7,4 kW", 7.4],
    ["DC\n50 kW", 50],
    ["22 kW", missing],
    ["Ø výkon DC 48 kW", missing],
    ["Ø DC 48 kW", missing],
    ["Nabíjecí výkon DC 48 kW", missing],
    ["Výkon\nDC 48 kW", missing],
    ["Průměrný výkon\nCCS 48 kW", missing],
    ["Charging power DC 48 kW", missing],
    ["Rychlost nabíjení DC 48 kW", missing],
    ["Výkon stanice DC 50 kW", 50],
    ["Max. výkon 150 kW CCS", missing],
    ["Průměrný výkon DC 48 kW", missing],
    ["Špička AC 11 kW", missing],
    ["AC 22 kW\nDC 50 kW", unclear],
  ])("%s", (lines, expected) => {
    expect(readWith(lines).power).toEqual(expected);
  });
});

describe("Reading a Receipt: Duration (spec case 62)", () => {
  const duration = (lines: string) => readWith(lines).duration;
  const unreadable = { reason: "unreadable" };

  it.each([
    ["Doba 02:36:10", 9370],
    ["Doba O2:36:1O", 9370],
    ["Trvání: 01:55:00", 6900],
    ["Trvání: 01:55:00 Horní Lhota", 6900],
    ["Trvaní 50 min", 3000],
    ["Doba 5O min", 3000],
    ["Celková doba nabíjení: 1 h 5 min", 3900],
    ["Duration 1h 02m", 3720],
    ["Doba\n50 min", 3000],
    ["Doba 01:55:00\nTrvání 115 min", 6900],
  ])("%s", (lines, expected) => {
    expect(duration(lines)).toBe(expected);
  });

  it.each([
    // Hours and minutes, or minutes and seconds?
    "Doba 38:12",
    "Doba 02:76:10",
    "Doba 00:00:00",
    "Doba 02.10.26",
    "Doba 1,5 h",
    "Doba 1 h l5 min",
    "Doba 0236:10",
    "Doba 72:36:10",
    "Doba 50 min zdarma",
  ])("%s can't be trusted", (line) => {
    expect(duration(line)).toEqual(unreadable);
  });

  it("is never an average, a peak or another time", () => {
    for (const line of [
      "Průměrná doba 50 min",
      "Ø doba 50 min",
      "Průměr 50 min",
      "Špička 00:50:00",
      "Max. doba 180 min",
      "Doba zdarma 30 min",
      "Provozní doba 08:00:00",
      "Doba do 80 %: 30 min",
      "Poplatek po 30 min",
      "00:50:00",
    ])
      expect(duration(line), line).toEqual(missing);
  });

  it("stays empty when two differ", () => {
    expect(duration("Doba 50 min\nTrvání 55 min")).toEqual(unclear);
    expect(duration("Doba 00:50:00 00:55:00")).toEqual(unreadable);
  });

  it("pairs a label with its value by position", () => {
    const at = (...lines: Parameters<typeof placed>) => read(placed(["Start 05.12.2026", 20, 10], ...lines)).duration;
    expect(at(["Průměr", 20, 60], ["Doba", 20, 90], ["01:10:00", 300, 60], ["00:50:00", 300, 91])).toBe(3000);
    expect(at(["Doba", 20, 60], ["1 hod", 300, 60], ["15 min", 350, 60])).toBe(4500);
    expect(at(["Energie", 20, 60], ["Doba", 220, 60], ["41 kWh", 20, 84], ["50 min", 220, 84])).toBe(3000);
    expect(at(["1 hod", 220, 60], ["15 min", 268, 60], ["Doba", 220, 84])).toBe(4500);
    // The value above has a label of its own.
    expect(at(["Průměr", 20, 60], ["30 min", 20, 84], ["Doba", 20, 108])).toEqual(missing);
  });

  describe("from the start and end", () => {
    const between = (lines: string) => read(plain(`Energie 30,00 kWh\n${lines}`)).duration;

    it.each([
      ["Začátek 03.12.2026 21:10\nKonec 04.12.2026 06:55", 35100],
      ["Start: 3. 12. 2026 21:10:30\nUkončení nabíjení: 3. 12. 2026 21:50:00", 2370],
      ["Start Dec 3, 2026 O9:10\nEnd Dec 3, 2026 10:00", 3000],
    ])("%s", (lines, expected) => {
      expect(between(lines)).toBe(expected);
    });

    it("reads a date and time in two columns", () => {
      const receipt = placed(
        ["Začátek", 20, 10],
        ["Konec", 20, 40],
        ["03.12.2026", 200, 10],
        ["04.12.2026", 200, 40],
        ["23:10", 400, 10],
        ["01:05", 400, 40],
      );
      expect(read(receipt).duration).toBe(6900);
    });

    it("needs a date and time of both", () => {
      expect(between("Začátek 03.12.2026 21:10\nKonec 06:55")).toEqual(missing);
      expect(between("Začátek 03.12.2026\nKonec 04.12.2026")).toEqual(missing);
      expect(between("Začátek 03.12.2026 21:10")).toEqual(missing);
      expect(between("Start 03.12.2026 09:10 PM\nEnd 03.12.2026 10:55 PM")).toEqual(missing);
      expect(between("Začátek blokace 03.12.2026 21:10\nKonec blokace 03.12.2026 21:40")).toEqual(missing);
    });

    it("stays empty when they contradict each other or are too far apart", () => {
      expect(between("Začátek 03.12.2026 21:10\nKonec 03.12.2026 06:55")).toEqual(unclear);
      expect(between("Začátek 03.12.2026 21:10\nZačátek 03.12.2026 21:40\nKonec 03.12.2026 22:00")).toEqual(unclear);
      expect(between("Začátek 01.12.2026 00:00\nKonec 20.12.2026 23:59")).toEqual(unreadable);
    });

    it("must agree with the labelled one, give or take a minute", () => {
      const times = "Začátek 03.12.2026 21:10\nKonec 03.12.2026 22:00\n";
      expect(between(`${times}Doba 00:50:40`)).toBe(3040);
      expect(between(`${times}Doba 01:50:00`)).toEqual(unclear);
      expect(between(`${times}Doba 50:00`)).toEqual(unreadable);
    });

    it("leave no labelled one either when they contradict each other", () => {
      const labelled = (times: string) => between(`${times}\nDoba 00:50:00`);
      expect(labelled("Začátek 03.12.2026 21:10\nKonec 03.12.2026 06:55")).toEqual(unclear);
      expect(labelled("Začátek 03.12.2026 21:10\nZačátek 03.12.2026 21:40\nKonec 03.12.2026 22:00")).toEqual(unclear);
      expect(labelled("Začátek 03.12.2026 21:10\nZačátek 03.12.2026 21:40")).toEqual(unclear);
      expect(labelled("Začátek 01.12.2026 00:00\nKonec 20.12.2026 23:59")).toEqual(unreadable);
    });

    it("don't matter for a labelled one when they are missing or past midnight", () => {
      const labelled = (times: string) => between(`${times}\nDoba 00:50:00`);
      expect(labelled("Začátek 03.12.2026 21:10")).toBe(3000);
      expect(labelled("Začátek 03.12.2026 21:10\nKonec 22:00")).toBe(3000);
      expect(labelled("Začátek 03.12.2026\nKonec 03.12.2026")).toBe(3000);
      expect(labelled("Začátek 03.12.2026 23:30\nKonec 04.12.2026 00:20")).toBe(3000);
    });
  });
});

describe("Reading a Receipt: AC or DC", () => {
  it.each([
    ["Typ 2- AC - 22 kW", "AC"],
    ["Konektor CCS DC", "DC"],
    ["DC", "DC"],
    ["Ø DC 48 kW", "DC"],
    ["Typ 2 22 kW", null],
    ["AC 22 kW\nDC 50 kW", null],
    ["Nabíjení AC/DC", null],
    ["Vozidlo max. DC 130 kW", null],
    ["Doklad DC-1234", null],
    ["Motel AC Lhota", null],
  ])("%s", (lines, expected) => {
    const reading = readReceipt(docWithPlaces(), plain(`Energie 30,00 kWh\n${lines}`), NOW);
    expect(reading).toMatchObject({ outcome: "read", current: expected });
  });
});
