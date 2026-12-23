import { registerPlugin } from "@capacitor/core";

/** The text of a Receipt: lines with their bounding boxes, in pixels of the upright page. */
export type ReceiptText = {
  pages: {
    width: number;
    height: number;
    lines: { text: string; box: { left: number; top: number; right: number; bottom: number } }[];
  }[];
};

/** `password`: a protected PDF; `unreadable`: anything else that can't be opened. */
export type ReceiptOcrErrorCode = "password" | "unreadable";

/**
 * The local Capacitor plugin that reads a Receipt with on-device OCR
 * (`android/app/src/main/java/…/ReceiptOcrPlugin.java`). In `npm run dev`
 * made-up sample lines stand in (`receipt-ocr-web.ts`).
 */
export type ReceiptOcrPluginApi = {
  /**
   * `data` is an image or a PDF as base64 (the first 3 pages are read).
   * Rejects with a `ReceiptOcrErrorCode` in the error's `code`.
   */
  recognize(options: { data: string }): Promise<ReceiptText>;
};

/** The registration name matches `@CapacitorPlugin(name = "ReceiptOcr")`. */
export const ReceiptOcrPlugin = registerPlugin<ReceiptOcrPluginApi>("ReceiptOcr", {
  web: () => import("./receipt-ocr-web.ts").then(({ ReceiptOcrWeb }) => new ReceiptOcrWeb()),
});
