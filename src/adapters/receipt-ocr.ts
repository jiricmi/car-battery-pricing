import type { ReceiptText } from "../core/index.ts";
import { ReceiptOcrPlugin, type ReceiptOcrErrorCode } from "./receipt-ocr-plugin.ts";

export type RecognizeReceiptResult = { ok: true; text: ReceiptText } | { ok: false; error: ReceiptOcrErrorCode };

/** Reads the text of a picked image or PDF on the phone. Never throws. */
export async function recognizeReceipt(file: Blob): Promise<RecognizeReceiptResult> {
  try {
    return { ok: true, text: await ReceiptOcrPlugin.recognize({ data: await toBase64(file) }) };
  } catch (error) {
    console.error("Reading the Receipt failed", error);
    return { ok: false, error: isPasswordError(error) ? "password" : "unreadable" };
  }
}

function isPasswordError(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "password";
}

function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // "data:<type>;base64,<data>"
      const url = reader.result as string;
      resolve(url.slice(url.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
