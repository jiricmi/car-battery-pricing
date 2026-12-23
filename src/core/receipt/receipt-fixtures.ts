// Receipt text for the tests. Every Receipt here is invented: real Receipt
// text never enters the repo.
import type { ReceiptLine, ReceiptPage, ReceiptText } from "./layout.ts";

/** One line: its text, left edge, top edge and text height. */
export type PlacedLine = readonly [text: string, left: number, top: number, height?: number];

/** A page with its lines at given positions, in the order given (OCR returns columns, not rows). */
export function placedPage(...lines: PlacedLine[]): ReceiptPage {
  return page(
    lines.map(([text, left, top, height = 16]) => ({
      text,
      box: { left, top, right: left + Math.round(text.length * height * 0.52), bottom: top + height },
    })),
  );
}

/** A one-page Receipt with its lines at given positions. */
export function placed(...lines: PlacedLine[]): ReceiptText {
  return { pages: [placedPage(...lines)] };
}

/** A one-page Receipt with its lines under each other, one per line of `text`. */
export function plain(text: string): ReceiptText {
  return { pages: [placedPage(...text.split("\n").map((line, row): PlacedLine => [line, 0, row * 26]))] };
}

function page(lines: ReceiptLine[]): ReceiptPage {
  return { width: 1080, height: 2400, lines };
}

/** An app detail: labels first, then the values; average and peak power next to the charger's; a misread `*`. */
export const PRE_APP = placed(
  ["Detail nabíjení", 130, 10, 18],
  ["Zelený park", 20, 60, 22],
  ["cZ•PRE E1S8200+1", 20, 92],
  ["Typ 2- AC - 22 kW", 20, 120],
  ["Začátek", 20, 170],
  ["Energie", 20, 200],
  ["Prüměr", 20, 230],
  ["Spička", 20, 260],
  ["Doba", 20, 290],
  ["pondělí, 21.12.2026, 11:45", 190, 170],
  ["19,24 KWh", 300, 200],
  ["7,4 kW", 320, 230],
  ["11 kW", 325, 260],
  ["O2:36:10", 310, 290],
);

/** A station name on two lines, with a pin icon read as "9". */
export const EON_APP = placed(
  ["E.ON Drive", 150, 10, 18],
  ["Nabíjení 21.12.26 11:45", 20, 50],
  ["E.ON Kaufland Horní Lhota nad", 20, 90, 20],
  ["9 Lužnicí", 20, 114, 20],
  ["cz*UFC*E30000+2", 20, 146],
  ["Celková částka", 20, 200],
  ["Nabitá energie", 20, 230],
  ["Průměrný výkon", 20, 260],
  ["Špičkový výkon", 20, 290],
  ["409,47 CZK", 300, 201],
  ["40,95 kWh", 305, 231],
  ["48 kW", 330, 260],
  ["74 kW", 330, 290],
);

/** A car maker's app: a Czech month in American order, whole kWh, no amount. */
export const FORDPASS = placed(
  ["FordPass", 150, 10, 18],
  ["Podrobnosti", 20, 40],
  ["prosince 21, 2026", 20, 80],
  ["E.ON Drive Horní Lhota", 20, 110],
  ["41 kWh", 20, 160, 26],
  ["Přidaná energie", 20, 192],
  ["50 min", 220, 160, 26],
  ["Doba", 220, 192],
);

/** Nothing marks which line is the station. */
export const UNKNOWN_STATION = placed(
  ["FordPass", 150, 10, 18],
  ["prosince 19, 2026", 20, 80],
  ["Obchodní centrum Sever", 20, 110],
  ["12 kWh", 20, 160, 26],
);

/** An invoice's table row: base, VAT and total next to an EVSE ID ending in "+2". */
export const INVOICE_TABLE = plain(`Daňový doklad
E.ON Energie, a. s.
Datum vystaveni: 09.12.2026
Datum splatnosti: 23.12.2026
DUZP: 09.12.2026
Datum: 09.12.2026 Tarif: Ukázka
Dobijeci relace CZ*PRE*E240137+2 205,45 K¢ 43,14 K¢ 248,59 k¢
Začátek 08.12.2026 23:10 Type 2 (21%)
Konec 09.12.2026 01:05 Vymyšlená
Trvání: 01:55:00 Horní Lhota
Energie: 21,4370 kWh`);

/** Issued vs. charged; base, VAT, total; a labelled station. */
export const VAT_INVOICE = plain(`DAŇOVÝ DOKLAD č. 2026120345
Datum vystavení: 15.12.2026
Datum uskutečnění plnění: 12.12.2026
Nabíjení AC 22 kW
Stanice: Praha, Ukázková
Množství 12,350 kWh
Jednotková cena 7,90 Kč/kWh
Základ DPH 21 % 80,63 Kč
DPH 21 % 16,93 Kč
Celkem k úhradě 97,56 Kč`);

/** A hold on the card, part of it released, the rest charged; ends the next day. */
export const CARD_HOLD = plain(`Relace ukončena
Start 03.12.2026 21:10
Konec 04.12.2026 06:55
Odebráno: 44,1 kWh
Blokace na kartě 1 500,00 Kč
Uvolněno 1 042,73 Kč
Účtováno 457,27 Kč`);

export const ENGLISH_APP = plain(`Charging session
Dec 14, 2026 · 07:15
Energy delivered 51.74 kWh
Duration 1h 02m
Price 9.57 CZK/kWh
Total CZK 494.95
Paid with Visa •••• 4242`);

export const FREE_CHARGING = plain(`Nabíjení zdarma
08.11.2026
Energie 20,00 kWh
Cena 0,00 Kč`);

export const CHARGER_DISPLAY = plain(`CHARGING COMPLETE
kWh
27.6S
00:38:12
SOC 80%
Please unplug`);

export const PAID_IN_EUROS = plain(`Start 05.12.2026 14:02
DE*EBW*E912345*1
Energie 31,20 kWh
Celkem 18,41 €`);

/** A list of a month's Sessions. */
export const SEVERAL_SESSIONS = plain(`Výpis za listopad 2026
02.11.2026 Praha 12,40 kWh 117,80 Kč
15.11.2026 Brno 30,02 kWh 285,19 Kč
Celkem 42,42 kWh 402,99 Kč`);
