// Dev-only stand-in for the ReceiptOcr plugin (`npm run dev`): returns the
// same made-up Receipt for any picked file. Never used on the phone. From
// the devtools console, `receiptOcrWeb` changes the next results:
//   receiptOcrWeb.failWith = "password"    recognize() rejects (or "unreadable"; null = works)
//   receiptOcrWeb.delayMs = 10000          how long reading takes
//   receiptOcrWeb.text = { pages: [] }     other lines
import { WebPlugin } from "@capacitor/core";
import type { ReceiptText } from "../core/index.ts";
import type { ReceiptOcrErrorCode, ReceiptOcrPluginApi } from "./receipt-ocr-plugin.ts";

const line = (text: string, left: number, top: number, right: number): ReceiptText["pages"][number]["lines"][number] => ({
  text,
  box: { left, top, right, bottom: top + 40 },
});

/** Invented, never a real Receipt. Labels first, then values, as OCR reads columns. */
const SAMPLE: ReceiptText = {
  pages: [
    {
      width: 1080,
      height: 2400,
      lines: [
        line("Detail nabíjení", 60, 160, 420),
        line("Stanice", 60, 320, 200),
        line("Datum", 60, 420, 180),
        line("Konektor", 60, 520, 230),
        line("Energie", 60, 620, 200),
        line("Cena za kWh", 60, 720, 290),
        line("Celkem", 60, 820, 200),
        line("Vzorov, Zkušební 1", 620, 320, 1020),
        line("1. 12. 2026 10:15", 660, 420, 1020),
        line("Typ 2 · AC · 22 kW", 640, 520, 1020),
        line("20,00 kWh", 800, 620, 1020),
        line("10,00 Kč", 830, 720, 1020),
        line("200,00 Kč", 810, 820, 1020),
        line("CZ*PRE*E00000*1", 60, 960, 440),
      ],
    },
  ],
};

const devtools: { failWith: ReceiptOcrErrorCode | null; delayMs: number; text: ReceiptText } = {
  failWith: null,
  delayMs: 1500,
  text: SAMPLE,
};
Object.assign(globalThis, { receiptOcrWeb: devtools });

export class ReceiptOcrWeb extends WebPlugin implements ReceiptOcrPluginApi {
  async recognize(_options: { data: string }): Promise<ReceiptText> {
    await new Promise((resolve) => setTimeout(resolve, devtools.delayMs));
    if (devtools.failWith !== null) {
      throw Object.assign(new Error(`Simulated failure: ${devtools.failWith}`), { code: devtools.failWith });
    }
    return devtools.text;
  }
}
